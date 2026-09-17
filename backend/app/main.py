# from fastapi import FastAPI, Depends
from backend.app.database.Connection import engine, Base
from backend.app.models.user import User
from backend.app.routes.auth import router as auth_router
from backend.app.auth_dependency import get_current_user

from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Create database tables
Base.metadata.create_all(bind=engine)

# Authentication routes
app.include_router(auth_router)


@app.get("/")
def home():
    return {"message": "Welcome to FlowMart API"}


@app.get("/protected")
def protected_route(current_user: dict = Depends(get_current_user)):
    return {
        "message": "You are authenticated!",
        "user": current_user
    }