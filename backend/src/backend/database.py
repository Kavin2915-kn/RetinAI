import os
from typing import Dict, Any, Optional
import pymysql
from pymysql.cursors import DictCursor

DB_HOST = os.getenv("DB_HOST", "127.0.0.1")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "retinai_db")

# MySQL is optional in this deployment (no database on Render). Timeouts keep
# every probe bounded so a missing/unreachable server can never stall the API,
# /health or the startup path.
DB_CONNECT_TIMEOUT = int(os.getenv("DB_CONNECT_TIMEOUT", "3"))
DB_READ_TIMEOUT = int(os.getenv("DB_READ_TIMEOUT", "5"))

# Explicit opt-in/out via DB_ENABLED. When running on Render without an explicit
# DB_HOST, automatically disable MySQL so inference and health checks never block
# waiting on a non-existent localhost:3306 server. Local dev keeps XAMPP default.
_db_enabled_env = os.getenv("DB_ENABLED")
if _db_enabled_env is not None:
    DB_ENABLED = _db_enabled_env.strip().lower() in ("1", "true", "yes", "on")
elif os.getenv("RENDER") and not os.getenv("DB_HOST"):
    DB_ENABLED = False
else:
    DB_ENABLED = True


def is_db_enabled() -> bool:
    """Returns True when MySQL persistence is enabled for this runtime."""
    return DB_ENABLED


def get_db_connection(database: Optional[str] = DB_NAME) -> pymysql.Connection:
    """Creates a connection to the MySQL server."""
    if not DB_ENABLED:
        raise RuntimeError("MySQL database is disabled for this deployment.")
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=database,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=True,
        connect_timeout=DB_CONNECT_TIMEOUT,
        read_timeout=DB_READ_TIMEOUT,
        write_timeout=DB_READ_TIMEOUT
    )


def init_db() -> Dict[str, Any]:
    """
    Initializes the retina_db database and core tables if they do not already exist.
    """
    if not DB_ENABLED:
        return {"status": "disabled", "message": "MySQL persistence is disabled (optional in this deployment)."}
    try:
        # First ensure database exists
        server_conn = get_db_connection(database=None)
        with server_conn.cursor() as cur:
            cur.execute(f"CREATE DATABASE IF NOT EXISTS `{DB_NAME}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
        server_conn.close()

        # Connect to retina_db and create tables
        conn = get_db_connection(database=DB_NAME)
        with conn.cursor() as cur:
            # 1. Patients Table
            cur.execute("""
            CREATE TABLE IF NOT EXISTS `patients` (
                `id` VARCHAR(64) NOT NULL PRIMARY KEY,
                `name` VARCHAR(255) NOT NULL,
                `age` INT NULL,
                `gender` VARCHAR(32) NULL,
                `phone` VARCHAR(64) NULL,
                `diabetes_duration_years` FLOAT NULL,
                `blood_sugar_mg_dl` FLOAT NULL,
                `screening_date` DATE NULL,
                `screening_center` VARCHAR(255) NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """)

            # 2. Quality & Model Screening Records
            cur.execute("""
            CREATE TABLE IF NOT EXISTS `quality_assessments` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `patient_id` VARCHAR(64) NULL,
                `eye_side` VARCHAR(16) NOT NULL,
                `filename` VARCHAR(255) NULL,
                `quality_status` VARCHAR(32) NOT NULL,
                `classification` VARCHAR(32) NOT NULL,
                `confidence` FLOAT NOT NULL,
                `focus_score` INT NULL,
                `illumination_score` INT NULL,
                `field_visibility_score` INT NULL,
                `message` TEXT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_patient (`patient_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """)

            # 3. Clinical DR Screening Results
            cur.execute("""
            CREATE TABLE IF NOT EXISTS `dr_screenings` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `patient_id` VARCHAR(64) NULL,
                `eye_side` VARCHAR(16) NULL,
                `severity_level` INT NOT NULL DEFAULT 0,
                `severity_name` VARCHAR(64) NOT NULL,
                `confidence` FLOAT NOT NULL,
                `findings_json` TEXT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_dr_patient (`patient_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """)

        conn.close()
        return {"status": "success", "message": f"Database '{DB_NAME}' initialized successfully with all tables."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


def check_db_connection() -> Dict[str, Any]:
    """
    Checks connection health to the MySQL database and returns server information and tables.
    """
    if not DB_ENABLED:
        return {
            "connected": False,
            "enabled": False,
            "database": DB_NAME,
            "status": "disabled",
            "message": "MySQL persistence is optional and disabled in this environment."
        }
    try:
        conn = get_db_connection(database=DB_NAME)
        with conn.cursor() as cur:
            cur.execute("SELECT VERSION() AS version;")
            version_res = cur.fetchone()
            mysql_version = version_res["version"] if version_res else "unknown"

            cur.execute("SHOW TABLES;")
            tables_res = cur.fetchall()
            table_names = [list(row.values())[0] for row in tables_res]

            cur.execute("SELECT COUNT(*) AS total_patients FROM `patients`;")
            patients_count = cur.fetchone().get("total_patients", 0)

            cur.execute("SELECT COUNT(*) AS total_checks FROM `quality_assessments`;")
            checks_count = cur.fetchone().get("total_checks", 0)

        conn.close()
        return {
            "connected": True,
            "database": DB_NAME,
            "host": f"{DB_HOST}:{DB_PORT}",
            "mysql_version": mysql_version,
            "tables": table_names,
            "total_patients": patients_count,
            "total_quality_checks": checks_count,
            "status": "healthy"
        }
    except Exception as e:
        return {
            "connected": False,
            "database": DB_NAME,
            "host": f"{DB_HOST}:{DB_PORT}",
            "error": str(e),
            "status": "unhealthy"
        }


def save_dr_screening(
    patient_id: Optional[str],
    eye_side: str,
    severity_level: int,
    severity_name: str,
    confidence: float,
    findings_json: Optional[str] = None
) -> Dict[str, Any]:
    """Saves a DR screening result to retina_db."""
    if not DB_ENABLED:
        return {"status": "skipped", "message": "MySQL persistence disabled."}
    try:
        conn = get_db_connection(database=DB_NAME)
        with conn.cursor() as cur:
            cur.execute("""
            INSERT INTO `dr_screenings` (
                patient_id, eye_side, severity_level, severity_name, confidence, findings_json
            ) VALUES (%s, %s, %s, %s, %s, %s);
            """, (
                patient_id,
                eye_side,
                severity_level,
                severity_name,
                confidence,
                findings_json
            ))
        conn.close()
        return {"status": "success", "message": "DR screening recorded in retina_db."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


def get_dr_screenings(patient_id: Optional[str] = None, limit: int = 50) -> list:
    """Retrieves DR screening records from retina_db."""
    if not DB_ENABLED:
        return []
    try:
        conn = get_db_connection(database=DB_NAME)
        with conn.cursor() as cur:
            if patient_id:
                cur.execute(
                    "SELECT * FROM `dr_screenings` WHERE patient_id = %s ORDER BY created_at DESC LIMIT %s;",
                    (patient_id, limit)
                )
            else:
                cur.execute("SELECT * FROM `dr_screenings` ORDER BY created_at DESC LIMIT %s;", (limit,))
            records = cur.fetchall()
        conn.close()
        return records
    except Exception as e:
        print(f"[get_dr_screenings ERROR] {e}")
        return []

