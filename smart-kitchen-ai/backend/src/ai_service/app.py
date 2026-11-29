import base64
import json
import os
import time
import threading
import urllib.request
import unicodedata
from collections import defaultdict
from io import BytesIO
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from ultralytics import YOLO
from .detection_counts import deduplicate_detections, intersection_over_union

# Model giữ nguyên nhãn gốc; chỉ đổi tên trả về cho giao diện.
MODEL_PATH = Path(__file__).resolve().parents[2] / "model" / "best.pt"
LEGACY_SCAN_MODEL_PATH = MODEL_PATH.with_name("best-scan.pt")
CONVNEXT_MODEL_PATH = MODEL_PATH.with_name("convnext_food_75.pth.tar")
LABELS_PATH = Path(__file__).with_name("ingredient_labels_vi.json")
with LABELS_PATH.open(encoding="utf-8") as labels_file:
    LABELS_VI = json.load(labels_file)

RECALL_CLASSES = {
    "beef", "chicken", "chicken breast", "meat", "pork",
    "bell pepper", "green bell pepper", "red bell pepper", "yellow bell pepper",
}
LEGACY_CONFIDENCE_FLOORS = {
    "Cá": 0.65,
    "Thịt bò": 0.72,
    "Thịt gà": 0.72,
    "Thịt heo": 0.72,
    "Thịt": 0.75,
    "Xúc xích": 0.75,
}
CONVNEXT_PROTEIN_LABELS = {
    "chicken duck": ("Thịt gia cầm", "chicken"),
    "fish": ("Cá", "fish"),
    "meat": ("Thịt", "meat"),
    "pork": ("Thịt heo", "pork"),
    "sausage": ("Xúc xích", "sausage"),
    "shrimp": ("Tôm", "shrimp"),
    "crab": ("Cua", "crab"),
    "shellfish": ("Hải sản có vỏ", "shellfish"),
    "lamb": ("Thịt cừu", "lamb"),
    "steak": ("Thịt bò", "beef"),
}


def vietnamese_name(label):
    key = " ".join(str(label).strip().lower().replace("_", " ").split())
    # Nhãn mới chưa ánh xạ giữ nguyên để người dùng kiểm tra, không đoán tên.
    return LABELS_VI.get(key, str(label).strip())


model = YOLO(str(MODEL_PATH))  # Nạp model một lần khi dịch vụ khởi động.
# Model cũ có 6 lớp và nhận diện một số loại thịt/cá tốt trên ảnh nhiều nguyên liệu;
# chỉ dùng các dự đoán có độ tin cậy cao để bổ sung cho model chính.
legacy_scan_model = None
try:
    if LEGACY_SCAN_MODEL_PATH.is_file() and LEGACY_SCAN_MODEL_PATH.stat().st_size > 1_000_000:
        legacy_scan_model = YOLO(str(LEGACY_SCAN_MODEL_PATH))
except Exception as error:
    print(f"Không nạp được model bổ sung {LEGACY_SCAN_MODEL_PATH.name}: {error}")

# ConvNeXt nhận diện nhiều nhãn trên toàn ảnh nhưng không tạo bounding box.
# Các nhãn của nó chỉ được trả về như gợi ý chưa chọn, không tự lưu vào kho.
convnext_model = None
try:
    if CONVNEXT_MODEL_PATH.is_file() and CONVNEXT_MODEL_PATH.stat().st_size > 1_000_000:
        from .convnext_classifier import ConvNeXtFoodClassifier
        convnext_model = ConvNeXtFoodClassifier(CONVNEXT_MODEL_PATH)
except Exception as error:
    print(f"Không nạp được model gợi ý {CONVNEXT_MODEL_PATH.name}: {error}")


def crop_image_data_uri(image, box):
    """Tạo thumbnail cắt từ ảnh quét để dùng khi catalog không có ảnh riêng."""
    width, height = image.size
    left, top, right, bottom = [float(value) for value in box]
    pad_x = max(4, (right - left) * 0.08)
    pad_y = max(4, (bottom - top) * 0.08)
    bounds = (
        max(0, int(left - pad_x)),
        max(0, int(top - pad_y)),
        min(width, int(right + pad_x)),
        min(height, int(bottom + pad_y)),
    )
    if bounds[2] <= bounds[0] or bounds[3] <= bounds[1]:
        return None
    crop = image.crop(bounds).convert("RGB")
    crop.thumbnail((224, 224))
    output = BytesIO()
    crop.save(output, format="JPEG", quality=74, optimize=True)
    encoded = base64.b64encode(output.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


def detected_protein_family(name):
    """Map scan labels to coarse food families to avoid duplicate suggestions."""
    normalized = " ".join(str(name).strip().lower().split())
    ascii_name = "".join(
        char for char in unicodedata.normalize("NFD", normalized.replace("đ", "d"))
        if unicodedata.category(char) != "Mn"
    )
    if (ascii_name == "ca" or ascii_name.startswith("ca ")) and ascii_name not in {"ca chua", "ca tim", "ca rot"}:
        return "fish"
    if ascii_name.startswith("tom ") or ascii_name == "tom":
        return "shrimp"
    if ascii_name.startswith(("cua", "ghe")):
        return "crab"
    if any(word in ascii_name for word in ("ngheu", "hen", "so ", "hau", "bach tuoc", "muc")):
        return "shellfish"
    if any(word in ascii_name for word in ("uc ga", "thit ga", "chicken", "pollo")):
        return "chicken"
    if any(word in ascii_name for word in ("thit bo", "steak", "beef")):
        return "beef"
    if any(word in ascii_name for word in ("thit heo", "thit lon", "pork")):
        return "pork"
    if "xuc xich" in ascii_name or "sausage" in ascii_name:
        return "sausage"
    if "thit" in ascii_name or ascii_name == "meat":
        return "meat"
    if "hai san" in ascii_name:
        return "shellfish"
    return None


def setting(name, default=""):
    if name == "AI_TELEMETRY_SECRET":
        try:
            return (MODEL_PATH.parents[1] / ".ai-telemetry-secret").read_text(encoding="utf-8").strip()
        except OSError:
            pass
    if os.environ.get(name):
        return os.environ[name]
    env_path = MODEL_PATH.parents[1] / ".env"
    try:
        for line in env_path.read_text(encoding="utf-8").splitlines():
            key, separator, value = line.partition("=")
            if separator and key.strip() == name:
                return value.strip().strip('"').strip("'")
    except OSError:
        pass
    return default


def log_scan(status, started_at, error_code=None, authorization=None):
    secret = setting("AI_TELEMETRY_SECRET")
    if not secret:
        return
    payload = json.dumps({
        "status": status,
        "model": MODEL_PATH.name,
        "durationMs": max(0, round((time.monotonic() - started_at) * 1000)),
        "errorCode": error_code,
    }).encode("utf-8")

    def send():
        request = urllib.request.Request(
            setting("AI_TELEMETRY_URL", "http://127.0.0.1:3000/api/ai/telemetry"),
            data=payload,
            headers={"Content-Type": "application/json", "X-AI-Telemetry-Secret": secret, **({"Authorization": authorization} if authorization else {})},
            method="POST",
        )
        try:
            urllib.request.urlopen(request, timeout=2).close()
        except Exception:
            pass  # Telemetry must not interrupt image recognition.

    threading.Thread(target=send, daemon=True).start()

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {
        "success": True,
        "model": str(MODEL_PATH),
        "convnextSuggestions": convnext_model is not None,
    }

@app.post("/predict")
async def predict(file: UploadFile = File(...), authorization: Optional[str] = Header(default=None)):
    started_at = time.monotonic()
    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        log_scan("FAILURE", started_at, "UNSUPPORTED_IMAGE_TYPE", authorization)
        raise HTTPException(400, "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP")

    try:
        image = Image.open(BytesIO(await file.read())).convert("RGB")
    except UnidentifiedImageError:
        log_scan("FAILURE", started_at, "INVALID_IMAGE", authorization)
        raise HTTPException(400, "File gửi lên không phải ảnh hợp lệ")

    try:
        # Hạ ngưỡng lấy ứng viên để không bỏ sót thịt và ớt chuông; lọc riêng
        # theo lớp bên dưới để các lớp dễ nhầm như cam vẫn giữ ngưỡng chặt.
        result = model.predict(image, imgsz=640, conf=0.20, iou=0.45, verbose=False)[0]
    except Exception as error:
        log_scan("FAILURE", started_at, type(error).__name__, authorization)
        raise HTTPException(503, "Model gặp lỗi khi nhận diện ảnh") from error
    grouped = defaultdict(lambda: {"count": 0, "confidence": 0.0, "image": None})
    candidates = []

    for box in result.boxes:
        class_id = int(box.cls.item())
        raw_name = " ".join(str(model.names[class_id]).strip().lower().replace("_", " ").split())
        name = vietnamese_name(raw_name)
        confidence = float(box.conf.item())
        minimum_confidence = 0.25 if raw_name in RECALL_CLASSES else 0.35
        if confidence < minimum_confidence:
            continue

        candidates.append({
            "name": name,
            "confidence": confidence,
            "box": box.xyxy[0].tolist(),
        })

    if legacy_scan_model is not None:
        try:
            legacy_result = legacy_scan_model.predict(image, conf=0.35, iou=0.45, verbose=False)[0]
            for box in legacy_result.boxes:
                name = vietnamese_name(legacy_scan_model.names[int(box.cls.item())])
                confidence = float(box.conf.item())
                if confidence < LEGACY_CONFIDENCE_FLOORS.get(name, 1.01):
                    continue
                coordinates = box.xyxy[0].tolist()
                overlaps = [
                    item for item in candidates
                    if intersection_over_union(coordinates, item["box"]) >= 0.50
                ]
                same_item = next((item for item in overlaps if item["name"] == name), None)
                if same_item:
                    same_item["confidence"] = max(same_item["confidence"], confidence)
                    continue
                # Khi model cũ tự tin, ưu tiên nhãn của nó trên đúng vùng đó.
                candidates = [item for item in candidates if item not in overlaps]
                candidates.append({"name": name, "confidence": confidence, "box": coordinates})
        except Exception as error:
            print(f"Model bổ sung không xử lý được ảnh này: {error}")

    # Nếu cả hai lớp cùng bám đúng một vùng, ưu tiên ớt chuông thay vì cam.
    bell_peppers = [item for item in candidates if item["name"] == "Ớt chuông"]
    if bell_peppers:
        candidates = [
            item for item in candidates
            if item["name"] != "Cam"
            or not any(intersection_over_union(item["box"], pepper["box"]) >= 0.50 for pepper in bell_peppers)
        ]

    # Chỉ đếm một lần khi các class trùng nghĩa nhận cùng một vật thể.
    for item in deduplicate_detections(candidates):
        name = item["name"]
        group = grouped[name]
        group["count"] += 1
        if item["confidence"] >= group["confidence"]:
            group["confidence"] = item["confidence"]
            if len(grouped) <= 16:
                try:
                    group["image"] = crop_image_data_uri(image, item["box"])
                except Exception as error:
                    print(f"Không tạo được ảnh cắt cho {name}: {error}")

    detections = [
        {
            "name": name,
            "count": value["count"],
            "confidence": round(value["confidence"], 4),
            **({"image": value["image"]} if value["image"] else {}),
        }
        for name, value in grouped.items()
    ]

    if convnext_model is not None:
        try:
            probabilities = convnext_model.predict(image)
            present_families = {
                family for item in detections
                if (family := detected_protein_family(item["name"])) is not None
            }
            suggestions = []
            for english_name, (vietnamese_label, family) in CONVNEXT_PROTEIN_LABELS.items():
                confidence = float(probabilities.get(english_name, 0.0))
                if confidence < 0.50 or family == "meat":
                    continue
                # Suppress labels already found by YOLO and broad "meat" labels
                # when YOLO has already identified a specific meat.
                meat_families = {"chicken", "beef", "pork", "lamb", "sausage", "meat"}
                if family in present_families or (family == "meat" and present_families & meat_families):
                    continue
                if family in meat_families and "meat" in present_families:
                    continue
                if family == "shellfish" and present_families & {"shrimp", "crab"}:
                    continue
                suggestions.append({
                    "name": vietnamese_label,
                    "count": 1,
                    "confidence": round(confidence, 4),
                    "suggested": True,
                    # No per-object box is available from ConvNeXt. This full-photo
                    # thumbnail is shown with an explicit review label in mobile.
                    **({"image": crop_image_data_uri(image, [0, 0, image.width, image.height])}
                       if image.width and image.height else {}),
                })
                present_families.add(family)
            detections.extend(suggestions)
        except Exception as error:
            print(f"ConvNeXt không tạo được gợi ý cho ảnh này: {error}")

    log_scan("SUCCESS", started_at, authorization=authorization)
    return {"success": True, "detections": detections}
