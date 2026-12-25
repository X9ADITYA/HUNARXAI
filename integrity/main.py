from fastapi import FastAPI

app = FastAPI(title="Proof Over Pedigree Integrity", version="1.0.0")


@app.get("/health")
def health():
    return {"status": "ok", "judge0": "unknown", "ai": "unknown"}
