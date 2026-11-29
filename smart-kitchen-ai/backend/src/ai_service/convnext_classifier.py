"""Inference wrapper for Alas-V/ConvNeXt-Food-CLF-75.

The model is multi-label and classifies the full image; it does not return
object boxes. Keep its results as reviewable suggestions alongside YOLO.
"""
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch import nn


class ChannelAttention(nn.Module):
    def __init__(self, channels, reduction=16):
        super().__init__()
        self.avg_pool = nn.AdaptiveAvgPool2d(1)
        self.max_pool = nn.AdaptiveMaxPool2d(1)
        self.mlp = nn.Sequential(
            nn.Conv2d(channels, channels // reduction, 1, bias=False),
            nn.ReLU(inplace=True),
            nn.Conv2d(channels // reduction, channels, 1, bias=False),
        )
        self.sigmoid = nn.Sigmoid()

    def forward(self, values):
        weights = self.mlp(self.avg_pool(values)) + self.mlp(self.max_pool(values))
        return self.sigmoid(weights) * values


class SpatialAttention(nn.Module):
    def __init__(self, kernel_size=7):
        super().__init__()
        self.conv = nn.Conv2d(2, 1, kernel_size, padding=kernel_size // 2, bias=False)
        self.sigmoid = nn.Sigmoid()

    def forward(self, values):
        avg = torch.mean(values, dim=1, keepdim=True)
        maximum, _ = torch.max(values, dim=1, keepdim=True)
        return self.sigmoid(self.conv(torch.cat([avg, maximum], dim=1))) * values


class CBAM(nn.Module):
    def __init__(self, channels):
        super().__init__()
        self.channel_attention = ChannelAttention(channels)
        self.spatial_attention = SpatialAttention()

    def forward(self, values):
        return self.spatial_attention(self.channel_attention(values))


class GeM(nn.Module):
    def __init__(self, p=3, eps=1e-6):
        super().__init__()
        self.p = nn.Parameter(torch.ones(1) * p)
        self.eps = eps

    def forward(self, values):
        return (values.clamp(min=self.eps).pow(self.p).mean(dim=[2, 3])).pow(1.0 / self.p)


class CustomHead(nn.Module):
    def __init__(self, in_channels, num_classes, hidden=512, dropout=0.3):
        super().__init__()
        self.cbam = CBAM(in_channels)
        self.pool = GeM(p=3)
        self.fc1 = nn.Linear(in_channels, hidden)
        self.act = nn.GELU()
        self.dropout = nn.Dropout(dropout)
        self.fc2 = nn.Linear(hidden, num_classes)

    def forward(self, values):
        values = self.cbam(values)
        values = self.pool(values)
        values = self.fc1(values)
        values = self.act(values)
        values = self.dropout(values)
        return self.fc2(values)


class ConvNeXtFoodClassifier:
    """Loads the published checkpoint and returns multi-label probabilities."""

    def __init__(self, checkpoint_path: Path):
        import timm

        try:
            checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=False)
        except TypeError:  # PyTorch versions before the weights_only argument.
            checkpoint = torch.load(checkpoint_path, map_location="cpu")

        self.labels = checkpoint.get("ingredient_list")
        if not isinstance(self.labels, list) or len(self.labels) != 75:
            raise ValueError("ConvNeXt checkpoint không có danh sách đủ 75 nhãn")

        self.device = torch.device("cpu")
        self.model = timm.create_model("convnext_tiny", pretrained=False)
        in_features = self.model.head.fc.in_features
        self.model.head = CustomHead(in_features, len(self.labels))
        self.model.load_state_dict(checkpoint["model_state_dict"], strict=True)
        self.model.to(self.device).eval()

    @torch.inference_mode()
    def predict(self, image: Image.Image):
        # Match the publisher's validation transform: 640x640 resize and
        # ImageNet RGB normalization.
        resized = image.convert("RGB").resize((640, 640), Image.Resampling.BILINEAR)
        values = np.asarray(resized, dtype=np.float32) / 255.0
        values = (values - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array(
            [0.229, 0.224, 0.225], dtype=np.float32
        )
        tensor = torch.from_numpy(values).permute(2, 0, 1).unsqueeze(0).to(self.device)
        probabilities = torch.sigmoid(self.model(tensor))[0].cpu().tolist()
        return dict(zip(self.labels, probabilities))
