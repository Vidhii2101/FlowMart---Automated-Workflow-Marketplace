from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

import os
import sys

from sqlalchemy.exc import SQLAlchemyError

from .database.connection import SessionLocal, check_db_connection, DatabaseUnavailable, log as db_log
from .core.config import settings
from .models.user import User
from .routes.auth import router as auth_router
from .models.workflow import Workflow
from .routes.workflow import router as workflow_router
from .routes.admin import router as admin_router
from .routes.users import router as users_router
from .routes.orders import router as orders_router, admin_router as admin_orders_router, webhook_router as payments_webhook_router
from .routes.misc import router as misc_router
from .routes.admin_automation import router as admin_automation_router
from .routes.connections import router as connections_router
from .routes.executions import router as executions_router
from .routes.my_workflows import router as my_workflows_router
from .routes.wallet import router as wallet_router
from .services import execution_service
from .database.seed import seed_admin, seed_demo_data
from .models import Order, PasswordResetToken, NewsletterSubscription


def _abort_startup(message: str, *args) -> None:
    """Print the reason and stop the server process. os._exit skips the long
    traceback uvicorn would print for an exception raised during startup;
    nothing has been started yet, so there is nothing to clean up."""
    db_log.error("Startup aborted: " + message, *args)
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tables are created by the SQL files in migrations/.
    # Run `python migrations/migrate.py` before starting the server.
    try:
        check_db_connection()
    except DatabaseUnavailable as error:
        _abort_startup("%s", error)

    db = SessionLocal()
    try:
        seed_admin(db)
        seed_demo_data(db)
    except SQLAlchemyError as error:
        db.rollback()
        _abort_startup("seeding the admin/demo data failed. Have the migrations been run "
                       "(`python migrations/migrate.py`)? Error: %s", getattr(error, "orig", None) or error)
    finally:
        db.close()
    execution_service.start_worker()  # background runner for workflow test runs
    yield
    await execution_service.stop_worker()

app = FastAPI(title="FlowMart API", lifespan=lifespan)


# CORS - allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)
app.include_router(workflow_router)
app.include_router(admin_router)
app.include_router(users_router)
app.include_router(orders_router)
app.include_router(admin_orders_router)
app.include_router(payments_webhook_router)
app.include_router(misc_router)
app.include_router(admin_automation_router)
app.include_router(connections_router)
app.include_router(executions_router)
app.include_router(my_workflows_router)
app.include_router(wallet_router)


@app.get("/")
def root():
    return {"message": "FlowMart backend is running"}
