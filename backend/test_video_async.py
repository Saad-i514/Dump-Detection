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


if __name__ == "__main__":
    asyncio.run(run_video_async_tests())
