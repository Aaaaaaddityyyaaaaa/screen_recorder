# video_ai.py — YOLO + OCR (No FFMPEG, OpenCV + ImageIO fallback)
import os
os.environ['YOLO_VERBOSE'] = 'False'
import warnings
warnings.filterwarnings("ignore")

import cv2
import sys
import json
import pytesseract
from ultralytics import YOLO
from collections import Counter

# Optional: PIL and imageio for fallback
from PIL import Image
import imageio

# Update this path if Tesseract is elsewhere
pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

model = YOLO('yolov8n.pt')


def extract_frames(video_path, max_frames=8):
    frames = []

    # Try OpenCV first
    cap = cv2.VideoCapture(video_path)
    if cap.isOpened():
        count = 0
        while len(frames) < max_frames:
            ret, frame = cap.read()
            if not ret:
                break
            if count % 15 == 0:
                frames.append(frame)
            count += 1
        cap.release()
        if frames:
            return frames
    print("⚠️ OpenCV could not open video. Using ImageIO fallback...")

    # ImageIO fallback
    try:
        reader = imageio.get_reader(video_path)
        for i, frame in enumerate(reader):
            if len(frames) >= max_frames:
                break
            if i % 15 == 0:
                # Convert to BGR for OpenCV compatibility
                frame_cv = cv2.cvtColor(frame, cv2.COLOR_RGB2BGR)
                frames.append(frame_cv)
        reader.close()
        if frames:
            return frames
    except Exception as e:
        print(f"❌ ImageIO fallback failed: {e}")

    return frames


def detect_apps(frames):
    apps = []
    for frame in frames:
        results = model(frame)
        for r in results:
            for box in r.boxes:
                label = model.names[int(box.cls)]
                conf = float(box.conf)
                if conf > 0.6:
                    apps.append(label)
    return apps


def detect_text(frames):
    texts = []
    for frame in frames:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        text = pytesseract.image_to_string(gray)
        if len(text.strip()) > 3:
            texts.append(text.strip()[:30])
    return texts


def analyze_video(video_path):
    # Quick check
    import os
    if not os.path.exists(video_path) or os.path.getsize(video_path) < 100:
        return [{"task": "No video", "count": 1}]

    frames = extract_frames(video_path)
    if not frames:
        return [{"task": "No video", "count": 1}]

    # Detect apps and text
    app_labels = detect_apps(frames)
    app_count = Counter(app_labels)
    text_labels = detect_text(frames)

    automations = []
    app_map = {
        'laptop': 'Open Excel/Zoom',
        'keyboard': 'Typing',
        'mouse': 'Clicking'
    }
    for label, count in app_count.most_common(3):
        task = app_map.get(label, f"Use {label}")
        automations.append({"task": task, "count": count})

    if text_labels:
        automations.append({"task": f"Typed: {text_labels[0]}", "count": len(text_labels)})

    if not automations:
        automations = [{"task": "Screen activity", "count": len(frames)}]

    return automations


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps([{"task": "No video", "count": 1}]))
        sys.exit(0)

    video_file = sys.argv[1]
    result = analyze_video(video_file)
    print(json.dumps(result))
