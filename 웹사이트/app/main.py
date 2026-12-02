from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from .db import init_db
from .routers import admin, api, pages, trends


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="소성공인", lifespan=lifespan)
class NoCacheStatic(StaticFiles):
    """스타일·스크립트를 고쳤는데 브라우저가 예전 파일을 쓰는 일을 막는다."""
    async def get_response(self, path, scope):
        resp = await super().get_response(path, scope)
        resp.headers["Cache-Control"] = "no-cache"
        return resp


app.mount("/static", NoCacheStatic(directory=Path(__file__).parent / "static"), name="static")
app.include_router(pages.router)
app.include_router(admin.router)
app.include_router(api.router, prefix="/api")
app.include_router(trends.router, prefix="/api")
app.include_router(trends.page_router)
