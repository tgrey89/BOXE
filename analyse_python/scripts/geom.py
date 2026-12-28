"""Small geometry shared by impacts, coach, export."""
import numpy as np
from scipy.signal import savgol_filter

def gloves(kp):
    """glove centres [T,2,3] (left, right), 9 cm past the wrist along the forearm"""
    ax = kp[:,[9,10]] - kp[:,[7,8]]
    return kp[:,[9,10]] + .09*ax/np.linalg.norm(ax, axis=2, keepdims=True)

def velocity(p, fps):
    win = max(5, int(round(fps/6)) | 1)
    return savgol_filter(p, win, 3, deriv=1, delta=1/fps, axis=0)
