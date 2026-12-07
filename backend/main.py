from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.database import get_connection, create_tables
from app.menu_seeder import seed_curated_menu
from app.services.rag_service import index_knowledge_base

from app.routers.auth import router as auth_router
from app.routers.menu import router as menu_router
from app.routers.cart import router as cart_router
from app.routers.orders import router as orders_router
from app.routers.chat import router as chat_router
from app.routers.addresses import router as addresses_router


# ==========================================

app = FastAPI(
    title="SAVARGURI API",
    description="Backend API for the SAVARGURI food ordering application.",
    version="1.2.0"
)


@app.on_event("startup")
def initialize_application():
    print("Initializing PostgreSQL database...")
    create_tables()

    with get_connection() as connection:
        seed_curated_menu(connection)

    print("Rebuilding Chroma knowledge base...")
    index_knowledge_base(force_rebuild=True)
    print("SAVARGURI startup initialization complete.")


# ==========================================
app.include_router(auth_router)
app.include_router(menu_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(chat_router)
app.include_router(addresses_router)


# CORS CONFIGURATION
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# ==========================================


# ROOT ENDPOINT
# ==========================================

@app.get("/")
def home():
    return {
        "message": "Welcome to SAVARGURI API!",
        "status": "running",
        "version": "1.2.0"
    }


# ==========================================
# DATABASE HEALTH CHECK
# ==========================================

@app.get("/api/health")
def health_check():

    connection = get_connection()

    try:
        connection.execute("SELECT 1")

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Database connection failed."
        )

    finally:
        connection.close()
