import logging
import threading
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, HttpUrl
from langchain_community.document_loaders import WebBaseLoader

from app.chains import Chain
from app.portfolio import Portfolio
from app.utils import clean_text

logger = logging.getLogger(__name__)

app = FastAPI(title="Cold Email Generator API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_chain_lock = threading.Lock()
_portfolio_lock = threading.Lock()


def get_chain(request: Request) -> Chain:
    if not hasattr(request.app.state, "chain"):
        with _chain_lock:
            if not hasattr(request.app.state, "chain"):
                request.app.state.chain = Chain()
    return request.app.state.chain


def get_portfolio(request: Request) -> Portfolio:
    if not hasattr(request.app.state, "portfolio"):
        with _portfolio_lock:
            if not hasattr(request.app.state, "portfolio"):
                portfolio = Portfolio()
                portfolio.load_portfolio()
                request.app.state.portfolio = portfolio
    return request.app.state.portfolio


class GenerateEmailRequest(BaseModel):
    url: HttpUrl = Field(
        default="https://careers.nike.com/retail-assistant-athlete-16hrs-selfridges/job/R-81625",
        description="URL of the job page to scrape",
    )


class GenerateEmailResponse(BaseModel):
    emails: list[str]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/generate", response_model=GenerateEmailResponse)
def generate_email(
    request: GenerateEmailRequest,
    chain: Annotated[Chain, Depends(get_chain)],
    portfolio: Annotated[Portfolio, Depends(get_portfolio)],
) -> GenerateEmailResponse:
    try:
        loader = WebBaseLoader([str(request.url)])
        data = clean_text(loader.load().pop().page_content)
        jobs = chain.extract_jobs(data)

        emails: list[str] = []
        for job in jobs:
            skills = job.get("skills", [])
            links = portfolio.query_links(skills)
            email = chain.write_mail(job, links)
            emails.append(email)

        return GenerateEmailResponse(emails=emails)
    except Exception as exc:
        logger.exception("Failed to generate email for %s", request.url)
        raise HTTPException(status_code=500, detail="Failed to generate email.") from exc


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)