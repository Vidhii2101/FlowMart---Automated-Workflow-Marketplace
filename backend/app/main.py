from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database.connection import engine, Base
from .models.user import User
from .routes.auth import router as auth_router


Base.metadata.create_all(bind=engine)

app = FastAPI(title="FlowMart API")


# CORS - allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router)


@app.get("/")
def root():
    return {"message": "FlowMart backend is running"}