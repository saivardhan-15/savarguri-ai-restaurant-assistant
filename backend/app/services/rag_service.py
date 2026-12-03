
import hashlib
import re
from pathlib import Path

import chromadb


# ==========================================
# CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parents[2]

KNOWLEDGE_DIR = BASE_DIR / "data" / "knowledge_base"

CHROMA_DIR = BASE_DIR.parent / "database" / "savarguri_chroma"

COLLECTION_NAME = "savarguri_knowledge"

CHUNK_SIZE = 800


# ==========================================
# CHROMA DATABASE
# ==========================================

def get_collection():

    CHROMA_DIR.mkdir(parents=True, exist_ok=True)

    client = chromadb.PersistentClient(
        path=str(CHROMA_DIR)
    )

    return client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"}
    )


# ==========================================
# MARKDOWN SECTION CHUNKING
# ==========================================

def split_into_chunks(text: str) -> list[str]:

    sections = re.split(
        r"(?=^#{1,3}\s)",
        text,
        flags=re.MULTILINE
    )

    chunks = []

    for section in sections:

        section = section.strip()

        if not section:
            continue

        if len(section) <= CHUNK_SIZE:
            chunks.append(section)
            continue

        # Split oversized sections by paragraphs.
        paragraphs = section.split("\n\n")

        current_chunk = ""

        for paragraph in paragraphs:

            paragraph = paragraph.strip()

            if not paragraph:
                continue

            candidate = (
                f"{current_chunk}\n\n{paragraph}"
                if current_chunk else paragraph
            )

            if len(candidate) <= CHUNK_SIZE:

                current_chunk = candidate

            else:

                if current_chunk:
                    chunks.append(current_chunk)

                # Keep oversized paragraphs in smaller pieces.
                if len(paragraph) > CHUNK_SIZE:

                    for start in range(
                        0,
                        len(paragraph),
                        CHUNK_SIZE
                    ):

                        chunks.append(
                            paragraph[start:start + CHUNK_SIZE]
                        )

                    current_chunk = ""

                else:

                    current_chunk = paragraph

        if current_chunk:
            chunks.append(current_chunk)

    return chunks


# ==========================================
# KNOWLEDGE BASE INDEXING
# ==========================================

def index_knowledge_base(
    force_rebuild: bool = False
) -> int:

    KNOWLEDGE_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    client = chromadb.PersistentClient(
        path=str(CHROMA_DIR)
    )

    if force_rebuild:

        try:
            client.delete_collection(COLLECTION_NAME)
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"}
    )

    if collection.count() > 0 and not force_rebuild:

        print("Knowledge base is already indexed.")

        return collection.count()

    documents = []
    ids = []
    metadatas = []

    files = sorted(
        KNOWLEDGE_DIR.rglob("*.md")
    )

    for file_path in files:

        text = file_path.read_text(
            encoding="utf-8"
        )

        relative_path = str(
            file_path.relative_to(KNOWLEDGE_DIR)
        )

        chunks = split_into_chunks(text)

        for index, chunk in enumerate(chunks):

            unique_value = (
                f"{relative_path}:{index}:{chunk}"
            )

            chunk_id = hashlib.sha256(
                unique_value.encode("utf-8")
            ).hexdigest()

            documents.append(chunk)
            ids.append(chunk_id)

            metadatas.append({
                "source": relative_path,
                "chunk": index
            })

    if not documents:

        print("No Markdown knowledge documents found.")

        return 0

    collection.add(
        documents=documents,
        ids=ids,
        metadatas=metadatas
    )

    print("Knowledge base indexed successfully!")
    print(f"Chunks indexed: {len(documents)}")

    return len(documents)


# ==========================================
# RETRIEVE RELEVANT KNOWLEDGE
# ==========================================

def retrieve_context(
    query: str,
    n_results: int = 3
) -> str:

    query = query.strip()

    if not query:
        return ""

    collection = get_collection()

    if collection.count() == 0:

        index_knowledge_base()

        collection = get_collection()

    total = collection.count()

    if total == 0:
        return ""

    results = collection.query(
        query_texts=[query],
        n_results=min(n_results, total),
        include=[
            "documents",
            "metadatas",
            "distances"
        ]
    )

    documents = results.get(
        "documents", [[]]
    )[0]

    metadatas = results.get(
        "metadatas", [[]]
    )[0]

    context_parts = []

    for document, metadata in zip(
        documents,
        metadatas
    ):

        source = metadata.get(
            "source",
            "Unknown"
        )

        context_parts.append(
            f"Source: {source}\n{document}"
        )

    return "\n\n---\n\n".join(context_parts)


# ==========================================
# RUN DIRECTLY TO REBUILD INDEX
# ==========================================

if __name__ == "__main__":

    index_knowledge_base(
        force_rebuild=True
    )
