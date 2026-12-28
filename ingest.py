
import chromadb
from sentence_transformers import SentenceTransformer
from pypdf import PdfReader
import os

PDF_PATH = "data/universe_space_knowledge_guide.pdf"

# Load embedding model
print("Loading embedding model...")
embedding_model = SentenceTransformer("all-MiniLM-L6-v2")

# Create persistent ChromaDB database
client = chromadb.PersistentClient(path="chroma_db")

collection = client.get_or_create_collection(
    name="universe_space",
    metadata={"hnsw:space": "cosine"}
)

# Read PDF
reader = PdfReader(PDF_PATH)

documents = []
metadatas = []
ids = []

chunk_size = 1200
overlap = 200

print("Processing PDF...")

for page_number, page in enumerate(reader.pages, start=1):

    text = page.extract_text()

    if not text:
        continue

    text = " ".join(text.split())

    start = 0

    while start < len(text):

        end = start + chunk_size
        chunk = text[start:end]

        if len(chunk.strip()) > 50:
            documents.append(chunk)

            metadatas.append({
                "source": "universe_space_knowledge_guide.pdf",
                "page": page_number
            })

            ids.append(f"page_{page_number}_chunk_{len(ids)}")

        start += chunk_size - overlap

# Generate embeddings
print("Generating embeddings...")

embeddings = embedding_model.encode(
    documents,
    show_progress_bar=True
).tolist()

# Store in ChromaDB
if ids:
    collection.upsert(
        ids=ids,
        documents=documents,
        embeddings=embeddings,
        metadatas=metadatas
    )

print("Successfully stored", len(documents), "chunks!")
print("PDF ingestion completed.")
