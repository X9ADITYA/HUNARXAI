import io
from datetime import datetime, timezone

import pytest
from PIL import Image

from app.main import _sanitize_jpeg
from app.schemas import EventInput


def test_event_details_are_type_checked():
    event = EventInput.model_validate(
        {
            "clientId": "0f8f1c3e-1111-4222-8333-444455556666",
            "type": "paste_blocked",
            "at": datetime.now(timezone.utc).isoformat(),
            "level": 1,
            "details": {"length": 20},
        }
    )
    assert event.details == {"length": 20}
    with pytest.raises(ValueError):
        EventInput.model_validate(
            {
                "clientId": "0f8f1c3e-1111-4222-8333-444455556666",
                "type": "paste_blocked",
                "at": datetime.now(timezone.utc).isoformat(),
                "level": 1,
                "details": {"length": "20"},
            }
        )


def test_snapshot_jpeg_metadata_is_removed():
    source = io.BytesIO()
    image = Image.new("RGB", (2, 2), color="blue")
    exif = Image.Exif()
    exif[0x010E] = "private metadata"
    image.save(source, format="JPEG", exif=exif)

    sanitized = _sanitize_jpeg(source.getvalue())
    result = Image.open(io.BytesIO(sanitized))
    assert result.format == "JPEG"
    assert not result.getexif()


def test_snapshot_rejects_magic_bytes_without_valid_jpeg():
    with pytest.raises(ValueError, match="valid JPEG"):
        _sanitize_jpeg(b"\xff\xd8not-a-jpeg")
