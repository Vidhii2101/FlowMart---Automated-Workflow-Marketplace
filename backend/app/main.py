from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from .database.connection import SessionLocal
from .core.config import settings
from .models.user import User
from .routes.auth import router as auth_router
from .models.workflow import Workflow
from .routes.workflow import router as workflow_router
from .routes.admin import router as admin_router
from .routes.users import router as users_router
from .routes.orders import router as orders_router, admin_router as admin_orders_router
from .routes.misc import router as misc_router
from .database.seed import seed_admin, seed_demo_data
from .models import Order, PasswordResetToken, NewsletterSubscription


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Tables are created by the SQL files in migrations/.
    # Run `python migrations/migrate.py` before starting the server.
    db = SessionLocal()
    try:
        seed_admin(db)
        seed_demo_data(db)
    finally:
        db.close()
    yield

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
app.include_router(misc_router)


@app.get("/")
def root():
    return {"message": "FlowMart backend is running"}
