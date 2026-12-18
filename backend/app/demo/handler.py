from fastapi import APIRouter

from app.demo import catalog
from app.platform.apperr import NOT_FOUND, AppError

router = APIRouter(prefix="/v1/demo", tags=["demo"])


@router.get("/datasets")
def list_datasets() -> dict:
    """The synthetic example datasets (labelled synthetic; no real customers)."""
    return {"datasets": [catalog.describe(i) for i in catalog.dataset_ids()]}


@router.get("/datasets/{dataset_id}")
def get_dataset(dataset_id: str) -> dict:
    if dataset_id not in catalog.SPECS:
        raise AppError(NOT_FOUND, f"Unknown demo dataset '{dataset_id}'.", status=404)
    return {"meta": catalog.describe(dataset_id), "csv": catalog.load_csv(dataset_id)}
