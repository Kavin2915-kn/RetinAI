"""RetinAI FastAPI backend (Model 1 quality + Model 2 DR lesions + Model 3 ICDR severity).

Runtime memory budget
---------------------
The Render instance runs with 512 MB of RAM and 0.1 CPU. Torch/BLAS thread
pools and per-thread scratch buffers are sized from the *visible* CPU count,
which on a container is usually the host's core count - far more than the
instance can afford. Every environment variable below must be set before
numpy/torch are imported anywhere in this process, so this block stays at the
very top of the file.
"""

import os

_NUM_THREADS = str(max(1, int(os.environ.get("RETINAI_NUM_THREADS", "1"))))
for _thread_env in (
    "OMP_NUM_THREADS",
    "MKL_NUM_THREADS",
    "OPENBLAS_NUM_THREADS",
    "NUMEXPR_NUM_THREADS",
    "VECLIB_MAXIMUM_THREADS",
):
    os.environ.setdefault(_thread_env, _NUM_THREADS)

import sys
import json
import time
import asyncio
import weakref
import logging
from pathlib import Path
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel
from PIL import Image
from io import BytesIO

# Structured stdout logging so tracebacks and timing are visible in Render logs
logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("retinai.api")


def _get_rss_mb() -> Optional[float]:
    """Best-effort current process RSS in MB (Linux /proc/self/status)."""
    status_path = Path("/proc/self/status")
    if status_path.exists():
        try:
            for line in status_path.read_text().splitlines():
                if line.startswith("VmRSS:"):
                    parts = line.split()
                    if len(parts) >= 2:
                        return round(int(parts[1]) / 1024.0, 1)
        except Exception:
            pass
    return None


def _get_mem_stats() -> Dict[str, Optional[float]]:
    """Best-effort current and peak RSS in MB (Linux /proc/self/status)."""
    stats: Dict[str, Optional[float]] = {"rss_mb": None, "peak_mb": None}
    status_path = Path("/proc/self/status")
    if status_path.exists():
        try:
            for line in status_path.read_text().splitlines():
                if line.startswith("VmRSS:"):
                    parts = line.split()
                    if len(parts) >= 2:
                        stats["rss_mb"] = round(int(parts[1]) / 1024.0, 1)
                elif line.startswith("VmHWM:"):
                    parts = line.split()
                    if len(parts) >= 2:
                        stats["peak_mb"] = round(int(parts[1]) / 1024.0, 1)
        except Exception:
            pass
    return stats


# Single-flight request serialization per event loop so concurrent left/right
# eye uploads wait in line BEFORE decoding full RGB bitmaps into RAM.
# WeakKeyDictionary keyed by the loop object itself avoids stale lock reuse
# when CPython reuses id(loop) across sequential event loops and automatically
# evicts closed loops.
_dr_inference_locks: "weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Lock]" = weakref.WeakKeyDictionary()


def _get_dr_request_lock() -> asyncio.Lock:
    loop = asyncio.get_running_loop()
    lock = _dr_inference_locks.get(loop)
    if lock is None:
        lock = asyncio.Lock()
        _dr_inference_locks[loop] = lock
    return lock

# Ensure src directory is in Python path for module imports
CURRENT_DIR = Path(__file__).resolve().parent
SRC_DIR = CURRENT_DIR / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

# Import Model Services (Model 1: Fundus Quality, Model 2: DR Lesion Detection, Model 3: DR Severity)
ModelUnavailableError = None
try:
    from backend.model_service import (
        predict_fundus_quality,
        FundusQualityModel,
        predict_dr_lesions,
        DRDetectionModel,
        predict_dr_severity,
        DRSeverityModel,
        get_models_status,
        ModelUnavailableError as _ModelUnavailableError,
    )
    ModelUnavailableError = _ModelUnavailableError
except ImportError:
    try:
        from src.backend.model_service import (  # type: ignore
            predict_fundus_quality,
            FundusQualityModel,
            predict_dr_lesions,
            DRDetectionModel,
            predict_dr_severity,
            DRSeverityModel,
            get_models_status,
            ModelUnavailableError as _ModelUnavailableError,
        )
        ModelUnavailableError = _ModelUnavailableError
    except Exception as e:
        predict_fundus_quality = None
        FundusQualityModel = None
        predict_dr_lesions = None
        DRDetectionModel = None
        predict_dr_severity = None
        DRSeverityModel = None
        get_models_status = None
        print(f"[main.py WARNING] Could not import model_service: {e}")

# Import Database Service
try:
    from backend.database import (
        init_db,
        check_db_connection,
        get_db_connection,
        save_dr_screening,
        get_dr_screenings
    )
except ImportError:
    try:
        from src.backend.database import (  # type: ignore
            init_db,
            check_db_connection,
            get_db_connection,
            save_dr_screening,
            get_dr_screenings
        )
    except Exception as e:
        init_db = None
        check_db_connection = None
        get_db_connection = None
        save_dr_screening = None
        get_dr_screenings = None
        print(f"[main.py WARNING] Could not import database: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize Database Schema at Startup (optional; auto-disabled on Render without DB_HOST)
    if init_db:
        try:
            db_init_result = init_db()
            logger.info("Database initialization: %s", db_init_result)
        except Exception as err:
            logger.warning("Database initialization skipped: %s", err)

    # Lazy loading: do NOT preload all 3 PyTorch models at startup. Each model
    # loads only when its endpoint is invoked, keeping startup RSS minimal.
    logger.info("RetinAI started with lazy model loading (rss_mb=%s peak_mb=%s)", _get_mem_stats()["rss_mb"], _get_mem_stats()["peak_mb"])
    yield


app = FastAPI(
    title="RetinAI DR Screening API",
    version="2.1.0",
    description="Triple AI Model Pipeline: Model 1 (Fundus Quality Assessment), Model 2 (DR Lesion Detection & Segmentation), Model 3 (ICDR DR Severity Classifier)",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    # Credentials must stay disabled while the wildcard origin is used:
    # browsers reject `Access-Control-Allow-Origin: *` combined with
    # `Access-Control-Allow-Credentials: true`.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Pydantic Schema for Patient
class PatientCreate(BaseModel):
    id: int
    name: str
    age: Optional[int] = None
    gender: Optional[str] = None
    phone: Optional[str] = None
    diabetes_duration_years: Optional[float] = None
    blood_sugar_mg_dl: Optional[float] = None
    screening_date: Optional[str] = None
    screening_center: Optional[str] = None


@app.get("/")
def home():
    m1_inst = FundusQualityModel._instance if FundusQualityModel else None
    m2_inst = DRDetectionModel._instance if DRDetectionModel else None
    m3_inst = DRSeverityModel._instance if DRSeverityModel else None
    db_status = check_db_connection() if check_db_connection else {"connected": False}
    
    return {
        "message": "RetinAI Multi-Model Screening Backend is Running!",
        "lazy_loading": True,
        "models": {
            "model_1_quality": {
                "name": "Fundus Quality Classifier (MobileNetV3)",
                "checkpoint": "image processing.pth",
                "loaded": bool(m1_inst and m1_inst.is_loaded),
                "available": bool(FundusQualityModel and FundusQualityModel.checkpoint_exists())
            },
            "model_2_detection": {
                "name": "DR Lesion Detector & Segmenter (UNet-4Ch)",
                "checkpoint": "detection.pth",
                "loaded": bool(m2_inst and m2_inst.is_loaded),
                "available": bool(DRDetectionModel and DRDetectionModel.checkpoint_exists())
            },
            "model_3_severity": {
                "name": "DR ICDR Severity Classifier (MobileNetV3)",
                "checkpoint": "severity.pth",
                "loaded": bool(m3_inst and m3_inst.is_loaded),
                "available": bool(DRSeverityModel and DRSeverityModel.checkpoint_exists())
            }
        },
        "database": {
            "connected": db_status.get("connected", False),
            "name": db_status.get("database", "retina_db"),
            "status": db_status.get("status", "unknown")
        }
    }


@app.get("/health")
def health_check():
    # Do NOT trigger lazy model loading during health probes.
    m1_inst = FundusQualityModel._instance if FundusQualityModel else None
    m2_inst = DRDetectionModel._instance if DRDetectionModel else None
    m3_inst = DRSeverityModel._instance if DRSeverityModel else None
    m1_ready = bool((m1_inst and m1_inst.is_loaded) or (FundusQualityModel and FundusQualityModel.checkpoint_exists()))
    m2_ready = bool((m2_inst and m2_inst.is_loaded) or (DRDetectionModel and DRDetectionModel.checkpoint_exists()))
    m3_ready = bool((m3_inst and m3_inst.is_loaded) or (DRSeverityModel and DRSeverityModel.checkpoint_exists()))
    db_status = check_db_connection() if check_db_connection else {"connected": False}
    
    return {
        "status": "healthy" if (m1_ready and m2_ready and m3_ready) else "degraded",
        "lazy_loading": True,
        "model_1_loaded": bool(m1_inst and m1_inst.is_loaded),
        "model_2_loaded": bool(m2_inst and m2_inst.is_loaded),
        "model_3_loaded": bool(m3_inst and m3_inst.is_loaded),
        "database_connected": db_status.get("connected", False)
    }


@app.get("/api/models-status")
def models_status():
    """
    Returns live status, architecture, and training metrics for Model 1, Model 2, and Model 3.
    Does not force lazy models to load into RAM.
    """
    if get_models_status:
        return get_models_status()
    
    m1_inst = FundusQualityModel._instance if FundusQualityModel else None
    m2_inst = DRDetectionModel._instance if DRDetectionModel else None
    m3_inst = DRSeverityModel._instance if DRSeverityModel else None
    return {
        "lazy_loading": True,
        "model_1_quality": {"is_loaded": bool(m1_inst and m1_inst.is_loaded), "filename": "image processing.pth"},
        "model_2_detection": {"is_loaded": bool(m2_inst and m2_inst.is_loaded), "filename": "detection.pth"},
        "model_3_severity": {"is_loaded": bool(m3_inst and m3_inst.is_loaded), "filename": "severity.pth"}
    }


@app.get("/api/memory")
def memory_usage():
    """
    Process memory diagnostics (Linux /proc). Used to verify that the worker
    stays inside the 512 MB budget on the hosting instance.
    """
    info: Dict[str, Any] = {"supported": False, "thread_limit": _NUM_THREADS}
    status_path = Path("/proc/self/status")
    if status_path.exists():
        info["supported"] = True
        try:
            for line in status_path.read_text().splitlines():
                if line.startswith(("VmRSS:", "VmHWM:", "VmSize:")):
                    key, _, rest = line.partition(":")
                    parts = rest.split()
                    if parts:
                        info[key.lower() + "_kb"] = int(parts[0])
            if "vmrss_kb" in info:
                info["rss_mb"] = round(info["vmrss_kb"] / 1024, 1)
            if "vmhwm_kb" in info:
                info["peak_mb"] = round(info["vmhwm_kb"] / 1024, 1)
        except Exception as e:
            info["error"] = str(e)
    try:
        import torch

        info["torch_num_threads"] = torch.get_num_threads()
    except Exception:
        pass
    return info


@app.get("/api/db-status")
def get_database_status():
    """
    Returns live connection status and metadata for XAMPP MySQL retina_db.
    """
    if check_db_connection is None:
        return {"connected": False, "error": "Database module not available"}
    return check_db_connection()


@app.post("/api/patients")
def create_or_update_patient(patient: PatientCreate):
    """
    Saves a registered patient into the MySQL retina_db database.
    """
    if get_db_connection is None:
        raise HTTPException(status_code=503, detail="Database service not available")

    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            sql = """
            INSERT INTO `patients` (
                id, name, age, gender, phone, diabetes_duration_years,
                blood_sugar_mg_dl, screening_date, screening_center
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
                name = VALUES(name),
                age = VALUES(age),
                gender = VALUES(gender),
                phone = VALUES(phone),
                diabetes_duration_years = VALUES(diabetes_duration_years),
                blood_sugar_mg_dl = VALUES(blood_sugar_mg_dl),
                screening_date = VALUES(screening_date),
                screening_center = VALUES(screening_center);
            """
            cur.execute(sql, (
                patient.id,
                patient.name,
                patient.age,
                patient.gender,
                patient.phone,
                patient.diabetes_duration_years,
                patient.blood_sugar_mg_dl,
                patient.screening_date,
                patient.screening_center
            ))
        conn.close()
        return {"status": "success", "patient_id": patient.id, "message": "Patient recorded in retina_db."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


@app.get("/api/patients")
def list_patients(limit: int = 50):
    """
    Retrieves registered patients from retina_db.
    """
    if get_db_connection is None:
        raise HTTPException(status_code=503, detail="Database service not available")

    try:
        conn = get_db_connection()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM `patients` ORDER BY `created_at` DESC LIMIT %s;", (limit,))
            patients = cur.fetchall()
        conn.close()
        return {"total": len(patients), "patients": patients}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


@app.post("/api/upload")
async def upload_image(file: UploadFile = File(...)):
    return {
        "filename": file.filename,
        "content_type": file.content_type,
        "message": "Image uploaded successfully!"
    }


# ============================================================================
# MODEL 1 ENDPOINT: FUNDUS QUALITY ASSESSMENT
# ============================================================================
@app.post("/api/quality-check")
async def quality_check(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None),
    eye_side: Optional[str] = Form("unspecified")
):
    image_data = await file.read()

    try:
        image = Image.open(BytesIO(image_data))
    except Exception as e:
        return {
            "filename": file.filename,
            "quality": "Bad",
            "is_fundus": False,
            "class_name": "NON_FUNDUS",
            "confidence": 0.0,
            "message": f"Invalid image file: {str(e)}"
        }

    width, height = image.size
    if width < 100 or height < 100:
        return {
            "quality": "Bad",
            "is_fundus": False,
            "class_name": "NON_FUNDUS",
            "confidence": 0.0,
            "width": width,
            "height": height,
            "message": "Image resolution is too low. Minimum required is 100x100."
        }

    # Run AI Model 1 validation (MobileNetV3 PyTorch Model: image processing.pth)
    if predict_fundus_quality is None:
        raise HTTPException(status_code=503, detail="Fundus quality model is not available on the server.")

    t_queue = time.perf_counter()
    mem_before = _get_mem_stats()
    async with _get_dr_request_lock():
        wait_ms = (time.perf_counter() - t_queue) * 1000
        t0 = time.perf_counter()
        logger.info(
            "quality-check start file=%s eye=%s size=%dx%d queue_wait_ms=%.1f rss_mb=%s peak_mb=%s",
            file.filename, eye_side, width, height, wait_ms,
            mem_before["rss_mb"], mem_before["peak_mb"],
        )
        try:
            # Release raw upload bytes once PIL has decoded the image into memory.
            image = image.convert("RGB")
            del image_data
            # Inference runs in the thread pool so the event loop (and the other
            # endpoints) stay responsive while the model works.
            result = await run_in_threadpool(predict_fundus_quality, image)
            mem_after = _get_mem_stats()
            logger.info(
                "quality-check ok file=%s eye=%s size=%dx%d quality=%s conf=%s elapsed_ms=%.1f queue_wait_ms=%.1f rss_mb=%s peak_mb=%s",
                file.filename, eye_side, width, height, result.get("quality"),
                result.get("confidence"), (time.perf_counter() - t0) * 1000, wait_ms,
                mem_after["rss_mb"], mem_after["peak_mb"],
            )
        except HTTPException:
            raise
        except Exception as e:
            mem_err = _get_mem_stats()
            logger.exception(
                "quality-check failed file=%s eye=%s size=%dx%d rss_mb=%s peak_mb=%s",
                file.filename, eye_side, width, height, mem_err["rss_mb"], mem_err["peak_mb"],
            )
            raise HTTPException(status_code=500, detail=f"Quality assessment error: {str(e)}")
        finally:
            try:
                image.close()
            except Exception:
                pass

    # Optionally persist assessment to MySQL retina_db (off event loop, non-blocking)
    if get_db_connection and patient_id:
        def _log_quality():
            conn = get_db_connection()
            try:
                with conn.cursor() as cur:
                    cur.execute("""
                    INSERT INTO `quality_assessments` (
                        patient_id, eye_side, filename, quality_status,
                        classification, confidence, message
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s);
                    """, (
                        patient_id,
                        eye_side,
                        file.filename,
                        result["quality"],
                        result["class_name"],
                        result["confidence"],
                        result["message"]
                    ))
            finally:
                conn.close()

        try:
            await run_in_threadpool(_log_quality)
        except Exception as db_err:
            logger.warning("quality-check DB log skipped: %s", db_err)

    return {
        "filename": file.filename,
        "quality": result["quality"],
        "is_fundus": result["is_fundus"],
        "class_name": result["class_name"],
        "confidence": result["confidence"],
        "probabilities": result["probabilities"],
        "width": result["width"],
        "height": result["height"],
        "message": result["message"],
        "model_status": result.get("model_status", "Active")
    }


# ============================================================================
# MODEL 2 ENDPOINT: DIABETIC RETINOPATHY LESION DETECTION & SEVERITY
# ============================================================================
@app.post("/api/dr-detection")
async def dr_detection(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None),
    eye_side: Optional[str] = Form("unspecified")
):
    image_data = await file.read()

    try:
        image = Image.open(BytesIO(image_data))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {str(e)}")

    width, height = image.size
    if width < 100 or height < 100:
        raise HTTPException(status_code=400, detail="Image resolution is too low for DR lesion detection.")

    # Run AI Model 2 detection (UNet 4-Channel PyTorch Model: detection.pth)
    if predict_dr_lesions is None:
        raise HTTPException(status_code=503, detail="DR detection model is not available on the server.")

    t_queue = time.perf_counter()
    upload_bytes = len(image_data)
    mem_start = _get_mem_stats()
    # Queue concurrent left/right requests BEFORE decoding full RGB bitmaps so
    # two huge decoded images never coexist in RAM simultaneously.
    async with _get_dr_request_lock():
        wait_ms = (time.perf_counter() - t_queue) * 1000
        t0 = time.perf_counter()
        logger.info(
            "dr-detection start file=%s eye=%s bytes=%d size=%dx%d queue_wait_ms=%.1f rss_mb=%s peak_mb=%s",
            file.filename, eye_side, upload_bytes, width, height, wait_ms,
            mem_start["rss_mb"], mem_start["peak_mb"],
        )
        try:
            # Release raw upload bytes once PIL has decoded the image into memory
            # so compressed bytes + decoded bitmap don't coexist during UNet 512x512.
            image = image.convert("RGB")
            del image_data
            # Inference runs in the thread pool so the event loop (and health
            # probes) stay responsive while the model works.
            result = await run_in_threadpool(predict_dr_lesions, image)
            mem_end = _get_mem_stats()
            logger.info(
                "dr-detection ok file=%s eye=%s severity=%s (%s) elapsed_ms=%.1f queue_wait_ms=%.1f rss_mb=%s peak_mb=%s",
                file.filename, eye_side, result.get("severity_level"),
                result.get("severity_name"), (time.perf_counter() - t0) * 1000, wait_ms,
                mem_end["rss_mb"], mem_end["peak_mb"],
            )
        except ModelUnavailableError as e:
            logger.error("dr-detection model unavailable file=%s eye=%s: %s", file.filename, eye_side, e)
            raise HTTPException(status_code=503, detail=str(e))
        except HTTPException:
            raise
        except Exception as e:
            mem_err = _get_mem_stats()
            logger.exception(
                "dr-detection failed file=%s eye=%s bytes=%d size=%dx%d elapsed_ms=%.1f rss_mb=%s peak_mb=%s",
                file.filename, eye_side, upload_bytes, width, height,
                (time.perf_counter() - t0) * 1000, mem_err["rss_mb"], mem_err["peak_mb"],
            )
            raise HTTPException(status_code=500, detail=f"DR Detection inference error: {str(e)}")
        finally:
            try:
                image.close()
            except Exception:
                pass

    # Optionally persist screening to MySQL retina_db (off event loop, non-blocking)
    if save_dr_screening and patient_id:
        try:
            await run_in_threadpool(
                save_dr_screening,
                patient_id=patient_id,
                eye_side=eye_side,
                severity_level=result["severity_level"] if result["severity_level"] is not None else -1,
                severity_name=result["severity_name"],
                confidence=result["confidence"],
                findings_json=json.dumps(result["findings"]),
            )
        except Exception as db_err:
            logger.warning("dr-detection DB log skipped: %s", db_err)

    return {
        "filename": file.filename,
        "status": "success",
        "patient_id": patient_id,
        "eye_side": eye_side,
        "model_name": result.get("model_name", "UNet-4Ch (detection.pth) + MobileNetV3 (severity.pth)"),
        "model_status": result.get("model_status", "Active"),
        "severity_level": result["severity_level"],
        "severity_name": result["severity_name"],
        "severity_code": result.get("severity_code", "N/A"),
        "severity_status": result.get("severity_status", "unavailable"),
        "is_severity_available": result.get("is_severity_available", False),
        "severity_confidence": result.get("severity_confidence", result["confidence"]),
        "severity_probabilities": result.get("severity_probabilities", {}),
        "severity_message": result.get("severity_message", ""),
        "is_experimental": result.get("is_experimental", True),
        "disclaimer": result.get("disclaimer", "Experimental AI model prediction for clinical screening support."),
        "confidence": result["confidence"],
        "recommendation": result.get("recommendation", ""),
        "findings": result["findings"],
        "detailed_findings": result.get("detailed_findings", []),
        "attention_regions": result.get("attention_regions", []),
        "total_lesion_count": result.get("total_lesion_count", 0),
        "metrics": result.get("metrics", {}),
        "severity_metrics": result.get("severity_metrics", {}),
        "message": result["message"]
    }


# ============================================================================
# MODEL 3 ENDPOINT: DIABETIC RETINOPATHY ICDR SEVERITY CLASSIFICATION
# ============================================================================
@app.post("/api/dr-severity")
async def dr_severity(
    file: UploadFile = File(...),
    patient_id: Optional[str] = Form(None),
    eye_side: Optional[str] = Form("unspecified")
):
    image_data = await file.read()

    try:
        image = Image.open(BytesIO(image_data))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {str(e)}")

    width, height = image.size
    if width < 100 or height < 100:
        raise HTTPException(status_code=400, detail="Image resolution is too low for DR severity assessment.")

    if predict_dr_severity is None:
        raise HTTPException(status_code=503, detail="DR severity model is not available on the server.")

    t_queue = time.perf_counter()
    mem_before = _get_mem_stats()
    async with _get_dr_request_lock():
        wait_ms = (time.perf_counter() - t_queue) * 1000
        t0 = time.perf_counter()
        logger.info(
            "dr-severity start file=%s eye=%s size=%dx%d queue_wait_ms=%.1f rss_mb=%s peak_mb=%s",
            file.filename, eye_side, width, height, wait_ms,
            mem_before["rss_mb"], mem_before["peak_mb"],
        )
        try:
            image = image.convert("RGB")
            del image_data
            result = await run_in_threadpool(predict_dr_severity, image)
            mem_after = _get_mem_stats()
            logger.info(
                "dr-severity ok file=%s eye=%s severity=%s elapsed_ms=%.1f queue_wait_ms=%.1f rss_mb=%s peak_mb=%s",
                file.filename, eye_side, result.get("severity_level"),
                (time.perf_counter() - t0) * 1000, wait_ms,
                mem_after["rss_mb"], mem_after["peak_mb"],
            )
        except HTTPException:
            raise
        except Exception as e:
            mem_err = _get_mem_stats()
            logger.exception(
                "dr-severity failed file=%s eye=%s size=%dx%d rss_mb=%s peak_mb=%s",
                file.filename, eye_side, width, height, mem_err["rss_mb"], mem_err["peak_mb"],
            )
            raise HTTPException(status_code=500, detail=f"DR Severity inference error: {str(e)}")
        finally:
            try:
                image.close()
            except Exception:
                pass

    return {
        "filename": file.filename,
        "status": "success",
        "patient_id": patient_id,
        "eye_side": eye_side,
        **result
    }


@app.get("/api/dr-screenings")
def list_screenings(patient_id: Optional[str] = None, limit: int = 50):
    """
    Retrieves stored DR screening reports from retina_db.
    """
    if get_dr_screenings is None:
        raise HTTPException(status_code=503, detail="Database service not available")
    
    screenings = get_dr_screenings(patient_id=patient_id, limit=limit)
    return {"total": len(screenings), "screenings": screenings}