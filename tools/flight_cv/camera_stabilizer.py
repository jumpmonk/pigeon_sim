import math
import cv2
import numpy as np


class CameraStabilizer:
    def __init__(self, width, height):
        self.width = width
        self.height = height
        self.prev_gray = None
        self.cam_tx = 0.0
        self.cam_ty = 0.0
        self.cam_scale = 1.0

    def step(self, gray):
        if self.prev_gray is None:
            self.prev_gray = gray
            return gray

        pts0 = cv2.goodFeaturesToTrack(self.prev_gray, maxCorners=180, qualityLevel=0.01, minDistance=24)
        warp = np.array(((1.0, 0.0, 0.0), (0.0, 1.0, 0.0)), dtype=np.float32)

        if pts0 is not None and len(pts0) >= 12:
            pts1, status, _ = cv2.calcOpticalFlowPyrLK(self.prev_gray, gray, pts0, None)
            mask = status.ravel() == 1
            good0 = pts0[mask]
            good1 = pts1[mask]
            if len(good0) >= 8:
                mat, _ = cv2.estimateAffinePartial2D(good0, good1, method=cv2.RANSAC, ransacReprojThreshold=3.0)
                if mat is not None:
                    warp = mat
                    scale_step = math.hypot(float(mat.item(0)), float(mat.item(1)))
                    self.cam_scale *= max(0.85, min(1.18, scale_step))
                    self.cam_tx += float(mat.item(2))
                    self.cam_ty += float(mat.item(5))

        stabilized = cv2.warpAffine(
            self.prev_gray, warp, (self.width, self.height),
            flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE
        )
        self.prev_gray = gray
        return stabilized
