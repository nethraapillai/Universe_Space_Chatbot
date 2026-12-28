
from flask import Flask, render_template, request, jsonify
import chromadb
from sentence_transformers import SentenceTransformer
import requests

app = Flask(__name__)

print("Loading embedding model...")

embedding_model = SentenceTransformer(
    "all-MiniLM-L6-v2"
)

print("Connecting to ChromaDB...")

client = chromadb.PersistentClient(
    path="chroma_db"
)

collection = client.get_collection(
    name="universe_space"
)

print("Chatbot backend is ready!")


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/chat", methods=["POST"])
def chat():

    try:
        data = request.get_json()
        question = data.get("message", "").strip()

        if not question:
            return jsonify({
                "answer": "Please enter a question."
            })

        # Generate question embedding
        query_embedding = embedding_model.encode(
            [question]
        ).tolist()

        # Retrieve relevant information
        results = collection.query(
            query_embeddings=query_embedding,
            n_results=4
        )

        documents = results["documents"][0]
        metadata = results["metadatas"][0]

        if not documents:
            return jsonify({
                "answer": "I couldn't find enough information about that in my space knowledge base."
            })

        # Build knowledge context
        context = ""

        for doc, meta in zip(documents, metadata):
            context += f"\nPDF Page: {meta['page']}\n{doc}\n"

        # AI prompt
        prompt = f"""
You are an educational Universe and Space AI assistant.

Answer the question using ONLY the provided knowledge.

Rules:
- Give clear and beginner-friendly answers.
- Do not invent scientific facts.
- If information is unavailable, say:
"I couldn't find enough information about that in my space knowledge base."
- Preserve approximate numerical values.
- Mention the PDF page numbers used.

KNOWLEDGE:
{context}

QUESTION:
{question}
"""

        # Send request to Ollama
        response = requests.post(
            "http://localhost:11434/api/chat",
            json={
                "model": "llama3.2",
                "messages": [
                    {
                        "role": "user",
                        "content": prompt
                    }
                ],
                "stream": False
            },
            timeout=120
        )

        response.raise_for_status()

        answer = response.json()["message"]["content"]

        return jsonify({
            "answer": answer
        })

    except Exception as e:

        print("Error:", str(e))

        return jsonify({
            "answer": "Something went wrong. Please check Ollama and Flask."
        }), 500


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
