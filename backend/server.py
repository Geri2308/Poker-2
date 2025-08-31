from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app
app = FastAPI(title="Poker Ranking PWA API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Pydantic Models
class Player(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    score: float = 0.0
    games_played: int = 0
    last_updated: datetime = Field(default_factory=datetime.utcnow)

class PlayerUpdate(BaseModel):
    score: float
    games_played: Optional[int] = None

class BlindLevel(BaseModel):
    level: int
    small_blind: int
    big_blind: int
    duration_minutes: int

class BlindTimer(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    tournament_name: str
    levels: List[BlindLevel]
    current_level: int = 0
    is_active: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class BlindTimerUpdate(BaseModel):
    tournament_name: Optional[str] = None
    levels: Optional[List[BlindLevel]] = None
    current_level: Optional[int] = None
    is_active: Optional[bool] = None

class AdminAuth(BaseModel):
    code: str

# Admin authentication
@api_router.post("/auth/admin")
async def authenticate_admin(auth: AdminAuth):
    if auth.code == "2112":
        return {"status": "admin", "message": "Admin access granted"}
    else:
        return {"status": "viewer", "message": "Viewer access only"}

# Player APIs
@api_router.get("/players", response_model=List[Player])
async def get_players():
    players = await db.players.find().to_list(1000)
    return [Player(**player) for player in players]

@api_router.post("/players", response_model=Player)
async def create_player(player: Player):
    player_dict = player.dict()
    await db.players.insert_one(player_dict)
    return player

@api_router.put("/players/{player_id}", response_model=Player)
async def update_player(player_id: str, update: PlayerUpdate):
    update_data = update.dict(exclude_unset=True)
    update_data["last_updated"] = datetime.utcnow()
    
    result = await db.players.update_one(
        {"id": player_id}, 
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Player not found")
    
    updated_player = await db.players.find_one({"id": player_id})
    return Player(**updated_player)

@api_router.delete("/players/{player_id}")
async def delete_player(player_id: str):
    result = await db.players.delete_one({"id": player_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Player not found")
    return {"message": "Player deleted successfully"}

# Blind Timer APIs
@api_router.get("/blindtimer", response_model=BlindTimer)
async def get_blind_timer():
    timer = await db.blind_timer.find_one()
    if not timer:
        # Create default timer if none exists
        default_timer = BlindTimer(
            tournament_name="Turnier 1",
            levels=[
                BlindLevel(level=1, small_blind=30, big_blind=50, duration_minutes=12),
                BlindLevel(level=2, small_blind=50, big_blind=100, duration_minutes=12),
                BlindLevel(level=3, small_blind=75, big_blind=150, duration_minutes=12),
                BlindLevel(level=4, small_blind=100, big_blind=200, duration_minutes=12),
                BlindLevel(level=5, small_blind=150, big_blind=300, duration_minutes=12),
            ]
        )
        await db.blind_timer.insert_one(default_timer.dict())
        return default_timer
    
    return BlindTimer(**timer)

@api_router.post("/blindtimer/save", response_model=BlindTimer)
async def save_blind_timer(timer_update: BlindTimerUpdate):
    try:
        # Get existing timer or create new one
        existing_timer = await db.blind_timer.find_one()
        
        if not existing_timer:
            # Create new timer
            new_timer = BlindTimer(
                tournament_name=timer_update.tournament_name or "Turnier 1",
                levels=timer_update.levels or [],
                current_level=timer_update.current_level or 0,
                is_active=timer_update.is_active or False
            )
            await db.blind_timer.insert_one(new_timer.dict())
            return new_timer
        else:
            # Update existing timer
            update_data = timer_update.dict(exclude_unset=True)
            update_data["updated_at"] = datetime.utcnow()
            
            await db.blind_timer.update_one(
                {"id": existing_timer["id"]},
                {"$set": update_data}
            )
            
            # Return updated timer
            updated_timer = await db.blind_timer.find_one({"id": existing_timer["id"]})
            return BlindTimer(**updated_timer)
            
    except Exception as e:
        logging.error(f"Error saving blind timer: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to save blind timer: {str(e)}")

@api_router.put("/blindtimer/level/{level}")
async def update_current_level(level: int):
    result = await db.blind_timer.update_one(
        {},
        {"$set": {"current_level": level, "updated_at": datetime.utcnow()}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Blind timer not found")
    
    return {"message": f"Current level updated to {level}"}

# Initialize default players
@api_router.post("/init-default-data")
async def initialize_default_data():
    # Check if players already exist
    existing_players = await db.players.count_documents({})
    if existing_players > 0:
        return {"message": "Default data already exists"}
    
    # Default players
    default_players = [
        Player(name="Geri", score=1250.0, games_played=15),
        Player(name="Sepp", score=980.0, games_played=12),
        Player(name="Toni", score=1450.0, games_played=18),
        Player(name="Max", score=750.0, games_played=10),
        Player(name="Franz", score=1100.0, games_played=14),
        Player(name="Hans", score=890.0, games_played=11),
        Player(name="Klaus", score=1320.0, games_played=16),
        Player(name="Werner", score=650.0, games_played=8),
        Player(name="Ludwig", score=1180.0, games_played=13),
        Player(name="Josef", score=920.0, games_played=9),
    ]
    
    # Insert players
    for player in default_players:
        await db.players.insert_one(player.dict())
    
    return {"message": "Default players created successfully"}

# Health check
@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow()}

# Include the router in the main app
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)