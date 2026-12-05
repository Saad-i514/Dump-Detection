"""Unit test verifying MLClient.detect_video falls back to /detect/video/jobs on HTTP 409."""
import asyncio
from unittest.mock import AsyncMock, MagicMock, patch

from app.services.ml_client import MLClient


def _mock_response(status_code: int, payload: dict) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = payload
    resp.text = str(payload)
    return resp


async def run_video_async_tests() -> None:
    client = MLClient(base_url="https://example-ml.test", timeout=10.0)

    mock_http = AsyncMock()
    mock_http.post.side_effect = [
        _mock_response(409, {"detail": "Use POST /detect/video/jobs and poll its status URL"}),
        _mock_response(202, {"job_id": "abc123", "status_url": "/detect/video/jobs/abc123"}),
    ]
    mock_http.get.side_effect = [
        _mock_response(200, {"job_id": "abc123", "status": "processing"}),
        _mock_response(
            200,
            {
                "job_id": "abc123",
                "status": "completed",
                "result": {
                    "frames_total": 10,
                    "frames_processed": 5,
                    "fps": 25.0,
                    "duration_s": 0.4,
                    "raw_detections": 2,
                    "unique_damages": 1,
                    "duplication_ratio": 2.0,
                    "tracks": [],
                    "by_class": {"Pothole": 1},
                    "by_severity": {"High": 1},
                    "peak_frame": 2,
                    "peak_count": 1,
                },
            },
        ),
    ]

    cm = MagicMock()
    cm.__aenter__ = AsyncMock(return_value=mock_http)
    cm.__aexit__ = AsyncMock(return_value=False)

    with patch("app.services.ml_client.httpx.AsyncClient", return_value=cm), patch(
        "app.services.ml_client.asyncio.sleep", new=AsyncMock()
    ):
        result = await client.detect_video(b"fake-mp4-bytes", filename="sample.mp4")

    assert result["unique_damages"] == 1
    assert result["by_class"]["Pothole"] == 1
    assert mock_http.post.call_count == 2
    assert mock_http.post.call_args_list[0].args[0] == "/detect/video"
    assert mock_http.post.call_args_list[1].args[0] == "/detect/video/jobs"
    assert mock_http.get.call_count == 2
    print("PASS: MLClient.detect_video async job fallback verified.")


async def run_video_ticket_grouping_test() -> None:
    """Verify /api/v1/reports/video creates at most 1 ticket per damage class with no duplicates."""
    import httpx
    from app.core.database import close_db, ensure_db_initialized
    from app.main import app

    await ensure_db_initialized()

    fake_ml_video = {
        "frames_total": 100,
        "frames_processed": 50,
        "fps": 25.0,
        "duration_s": 4.0,
        "raw_detections": 40,
        "unique_damages": 6,
        "duplication_ratio": 6.67,
        "by_class": {"Pothole": 5, "Transverse Crack": 1},
        "by_severity": {"High": 4, "Critical": 1, "Medium": 1},
        "tracks": [
            {"track_id": i, "class_id": 3, "best": {
                "class_id": 3, "code": "D40", "class_name": "Pothole",
                "confidence": 0.7, "bbox": [10, 10, 100, 100],
                "bbox_area": 8100, "relative_area": 0.05,
                "severity_score": 0.65 + (0.05 * i), "severity_level": "High",
                "severity_hex": "#E67E22", "severity_bgr": [34, 126, 230],
            }} for i in range(5)
        ] + [
            {"track_id": 5, "class_id": 1, "best": {
                "class_id": 1, "code": "D10", "class_name": "Transverse Crack",
                "confidence": 0.5, "bbox": [20, 20, 120, 60],
                "bbox_area": 4000, "relative_area": 0.02,
                "severity_score": 0.4, "severity_level": "Medium",
                "severity_hex": "#F1C40F", "severity_bgr": [15, 196, 241],
            }}
        ],
    }

    with patch("app.routers.reports.ml_client.detect_video", new=AsyncMock(return_value=fake_ml_video)):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
            resp = await ac.post(
                "/api/v1/reports/video",
                files={"file": ("clip.mp4", b"\x00\x00\x00\x18ftypmp42", "video/mp4")},
                data={"latitude": "24.9123", "longitude": "67.0812", "road_name": "Grouping Test Rd"},
            )

    await close_db()
    assert resp.status_code == 200, resp.text
    body = resp.json()
    tickets = body["tickets"]
    assert len(tickets) == 2, f"Expected 2 tickets (1 per class), got {len(tickets)}"
    codes = {t["primary_class_code"] for t in tickets}
    assert codes == {"D40", "D10"}, f"Unexpected codes: {codes}"
    ids = [t["id"] for t in tickets]
    assert len(ids) == len(set(ids)), "Duplicate ticket IDs returned!"
    print("PASS: /api/v1/reports/video groups detections into 1 ticket per damage class.")


if __name__ == "__main__":
    asyncio.run(run_video_async_tests())
    asyncio.run(run_video_ticket_grouping_test())
