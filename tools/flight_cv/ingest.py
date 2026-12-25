#!/usr/bin/env python3
import argparse
import datetime as dt
import json
import subprocess
import sys
import tempfile
from pathlib import Path
import imageio_ffmpeg

from cv_tracker import extract_visual_observations
from inverse_fbl import fit_physics_trajectory

def download_youtube(video_id_or_url, cache_dir, start_sec=0.0, dur_sec=10.0, browser="firefox"):
    cache_path = Path(cache_dir)
    cache_path.mkdir(parents=True, exist_ok=True)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in video_id_or_url)[-24:]
    out_file = cache_path / f"{safe_name}.mp4"
    if out_file.exists() and out_file.stat().st_size > 2_000_000:
        return out_file
    cmd = (
        sys.executable, "-m", "yt_dlp",
        "--extractor-args", "youtube:player_client=android_vr",
        "--no-part",
        "--retries", "3",
        "-f", "bestvideo[height<=1080][fps>=30][ext=mp4]/best[height<=1080][ext=mp4]/best",
        "-o", str(out_file),
        video_id_or_url,
    )
    subprocess.run(cmd, check=False)
    if out_file.exists() and out_file.stat().st_size > 2_000_000:
        return out_file
    raise RuntimeError("yt-dlp did not download enough video data")

def _export_browser_clip(video_path, out_mp4, start_sec, dur_sec):
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = (
        ffmpeg_exe, "-y",
        "-ss", f"{start_sec:.3f}",
        "-i", str(video_path),
        "-t", f"{dur_sec:.3f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
        "-an", "-movflags", "+faststart",
        str(out_mp4),
    )
    subprocess.run(cmd, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return out_mp4.exists() and out_mp4.stat().st_size > 10_000

def ingest_video(video_path, output_json, max_seconds=10.0, source_label="local", start_seconds=0.0):
    cv_data = extract_visual_observations(video_path, max_seconds=max_seconds, start_seconds=start_seconds)
    frames, rmse_m = fit_physics_trajectory(cv_data["observations"])
    out_path = Path(output_json)
    clip_path = out_path.with_suffix(".mp4")
    has_clip = _export_browser_clip(video_path, clip_path, start_seconds, max_seconds)
    payload = {
        "meta": {
            "videoClip": clip_path.name if has_clip else "",
            "clipStartSec": round(float(start_seconds), 3),
            "recordedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
            "source": source_label,
            "sourceFps": cv_data["fps"],
            "fitRmseMeters": round(rmse_m, 3),
            "fixedDt": 1.0 / 240.0,
            "model": "pro700",
            "preset": "smack",
        },
        "frames": frames,
    }
    Path(output_json).write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload

def main():
    parser = argparse.ArgumentParser(description="Ingest RC 3D flight video into 240 Hz PIGEON SIM JSON")
    parser.add_argument("--video", type=str, help="Path to local MP4/MOV/MKV video")
    parser.add_argument("--url", type=str, help="YouTube video URL")
    parser.add_argument("--id", type=str, help="11-character YouTube video ID")
    parser.add_argument("--browser", type=str, default="firefox", help="Browser for cookies (firefox, chrome, safari)")
    parser.add_argument("--out", type=str, default="tools/flight_cv/out_flight.json", help="Output JSON path")
    parser.add_argument("--start", type=float, default=0.0, help="Start timestamp in seconds")
    parser.add_argument("--seconds", type=float, default=10.0, help="Clip duration to process (seconds)")
    args = parser.parse_args()

    target = args.id or args.url
    if not args.video and not target:
        parser.error("Provide --video <path>, --id <youtube-id>, or --url <youtube-url>")

    if target:
        vid = download_youtube(target, "tools/flight_cv/.cache", args.start, args.seconds, args.browser)
        payload = ingest_video(vid, args.out, max_seconds=args.seconds, source_label=target, start_seconds=args.start)
    else:
        payload = ingest_video(args.video, args.out, max_seconds=args.seconds, source_label=args.video, start_seconds=args.start)

    print(f"Ingested {len(payload['frames'])} steps (240 Hz) -> {args.out} | Fit RMSE: {payload['meta']['fitRmseMeters']} m")

if __name__ == "__main__":
    main()
