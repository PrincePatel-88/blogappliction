# BlogApplication

A full-stack blogging platform with **secure cookie-based authentication**, a complete **social layer**, and **agentic AI features that run 100% locally** (LangGraph + Ollama + Chroma). No paid APIs and no cloud keys are needed.

![Django](https://img.shields.io/badge/Django-REST_Framework-092E20?logo=django)
![React](https://img.shields.io/badge/React-Redux_Toolkit-61DAFB?logo=react&logoColor=black)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS-06B6D4?logo=tailwindcss&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-Agents-1C3C3C)
![Ollama](https://img.shields.io/badge/Ollama-Local_LLM-000000)
![ChromaDB](https://img.shields.io/badge/ChromaDB-Vector_Store-FF6F00)

<!-- Add screenshots here, for example: ![Home](docs/home.png) -->

---

## Table of contents

1. [Highlights](#highlights)
2. [Features](#features)
3. [Architecture](#architecture)
4. [Tech stack](#tech-stack)
5. [Getting started](#getting-started)
6. [Environment variables](#environment-variables)
7. [API overview](#api-overview)
8. [Security design](#security-design)
9. [Project structure](#project-structure)
10. [Roadmap](#roadmap)

---

## Highlights

- **Security-first auth:** JWT stored only in HttpOnly cookies (never in localStorage), refresh-token rotation with blacklist, CSRF protection, strict CORS and rate limiting.
- **Complete social platform:** posts, likes, collapsible comments with replies, follows, public profiles, user search and saved posts.
- **Agentic RAG** over the blog content, with streamed answers and source links.
- **Human-in-the-loop AI writer:** nothing is saved without explicit approval.
- **Hybrid recommender:** semantic search combined with popularity, recency and personalization.
- **Free and private:** all models run locally through Ollama.

---

## Features

### Authentication and security

| Feature | Detail |
|---|---|
| Token storage | Access and refresh tokens live only in `HttpOnly`, `SameSite` cookies |
| Refresh rotation | Every refresh issues a new refresh token and blacklists the old one |
| CSRF protection | `X-CSRFToken` header is verified on every unsafe request |
| Axios interceptor | Single-flight refresh on 401, so parallel requests trigger only one refresh |
| Session persistence | A `/me` check on page load keeps the user logged in after refresh |
| Rate limiting | Scoped throttles for login, register, posts, likes, comments, follows, bookmarks and AI endpoints |
| Permissions | Deny by default, owner-only edit and delete, other users' objects return 404 |

### Blog

- Create, edit and delete posts with cover image, category, tags, draft and publish status
- Auto-generated unique slugs, excerpts and reading time
- Public feed with search, category filter, sorting (latest, popular, oldest) and pagination
- "My Posts" page with All / Published / Draft tabs
- Drafts are never exposed through any public endpoint

### Social

- **Likes** with optimistic UI updates
- **Comments** with one level of replies, edit and delete, collapsed by default (YouTube style, "View N replies")
- **Follow system:** follow / unfollow, followers and following lists, public author profiles with their published posts
- **User search** (login required), your own account is excluded from the results
- **Saved posts:** private bookmarks with their own page

### Agentic AI (runs locally)

| Agent | What it does |
|---|---|
| **Ask AI** (all blogs, or one post) | LangGraph agent with query condensing, routing, retrieval grading and a query-rewrite loop. Answers are grounded in published blogs, include source links, and stream token by token over SSE. Conversation memory is stored per user |
| **AI Blog Writer** | Plans an outline, writes section by section, suggests title, excerpt, category and tags, then pauses with LangGraph `interrupt()` for approval. Revise loop (max 5). The user uploads the cover image. The post is saved only after approval |
| **Recommender** | Understands the request, retrieves semantically per post, ranks with a hybrid score, applies a relevance threshold, and writes a short reason grounded in the post excerpt. Returns a "no match" message instead of random blogs |
| **For You feed** | Personalized ranking from likes, saves and follows, with a cold-start fallback |

Posts are indexed automatically through Django signals on publish, edit, unpublish and delete. Drafts are never indexed. A management command rebuilds the whole index.

---

## Architecture

```
React + Redux Toolkit + Tailwind CSS
        |  HttpOnly cookies + CSRF header
        v
Django REST Framework -- SimpleJWT (rotation + blacklist)
   |            |
   |            +-- Django signals --> Chroma (vector index)
   v
SQLite database

LangGraph agents --> Ollama (chat model + embedding model)

Ask AI:       condense -> route -> retrieve -> grade -> rewrite (loop) -> generate
AI Writer:    plan -> write sections (loop) -> assemble -> review (pause) -> save
Recommender:  understand -> retrieve -> rank -> check -> rewrite (loop) -> explain
```

### Recommender ranking

Relevance comes from vector similarity. Candidates below a relevance threshold are dropped before ranking, so a popular but unrelated post is never shown.

| Signal | Meaning |
|---|---|
| Relevance | Similarity between the query and the post |
| Popularity | Likes, comments and views on a log scale |
| Freshness | Exponential decay with a 60-day half-life |
| Personalization | Preferred categories (likes, saves) and followed authors |

---

## Tech stack

| Layer | Tools |
|---|---|
| Backend | Django, Django REST Framework, SimpleJWT, django-cors-headers |
| Frontend | React (Vite), Redux Toolkit, React Router, Axios, Tailwind CSS |
| AI | LangChain, LangGraph, Ollama, ChromaDB |
| Database | SQLite |

---

## Getting started

### Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer
- [Ollama](https://ollama.com) installed and running

### 1. Download the Ollama models

You need **one chat model** and **one embedding model**. Pick any models you like from the Ollama library.

```bash
ollama pull your-chat-model-name
ollama pull your-embedding-model-name
```

Example choices (any of these work, a small model is fine for a laptop):

| Purpose | Example model names |
|---|---|
| Chat model | `llama3.2:3b`, `qwen2.5:7b`, `llama3.1:8b` |
| Embedding model | `qwen3-embedding:0.6b`, `nomic-embed-text` |

Run `ollama list` to see the exact names installed on your machine. The names in your `.env` must match them exactly, including the tag.

> Choose the embedding model once and keep it. If you change it later, run `python manage.py reindex_posts` again, because old vectors will no longer match.

### 2. Backend

```bash
cd blog_backend/blogapp
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file next to `manage.py` (see [Environment variables](#environment-variables)), then:

```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Open the admin panel at `http://localhost:8000/admin/` and create a few **categories** and **tags**. The post form and the AI writer use only existing ones.

### 3. Index posts for the AI features

```bash
python manage.py reindex_posts
```

After this, new and edited posts are indexed automatically. Use this command again after changing the embedding model or deleting the `chroma_db/` folder.

### 4. Frontend

```bash
cd blog_frontend/blog-frontend
npm install
```

Create a `.env` file in the same folder (see below), then:

```bash
npm run dev
```

Open `http://localhost:5173`.

---

## Environment variables

Both `.env` files are git-ignored. The values below are **examples only**, replace them with your own.

**Backend:** `blog_backend/blogapp/.env`

```env
DJANGO_DEBUG=True
DJANGO_SECRET_KEY=your-secret-key
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=your-chat-model-name
OLLAMA_EMBED_MODEL=your-embedding-model-name
```

| Variable | Description |
|---|---|
| `DJANGO_DEBUG` | `True` for local development. Defaults to `False` when missing |
| `DJANGO_SECRET_KEY` | A long random string. Required when debug is off |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated host names |
| `OLLAMA_BASE_URL` | Where Ollama is running (default `http://localhost:11434`) |
| `OLLAMA_CHAT_MODEL` | Name of your chat model, exactly as shown by `ollama list` |
| `OLLAMA_EMBED_MODEL` | Name of your embedding model, exactly as shown by `ollama list` |

Generate a secret key:

```bash
python -c "from django.core.management.utils import get_random_secret_key as g; print(g())"
```

**Frontend:** `blog_frontend/blog-frontend/.env`

```env
VITE_API_URL=http://localhost:8000/api
```

This value is public (it is bundled into the browser code), so never put secrets in it.

---

## API overview

All endpoints are under `/api/`. Write requests need the auth cookies and the `X-CSRFToken` header.

| Area | Endpoints |
|---|---|
| Auth | `POST auth/register/`, `auth/login/`, `auth/refresh/`, `auth/logout/`, `GET auth/me/`, `GET/PATCH auth/profile/` |
| Posts | `GET/POST posts/`, `GET/PATCH/DELETE posts/<slug>/`, `GET posts/my-posts/` |
| Taxonomy | `GET categories/`, `GET tags/` |
| Likes | `POST/DELETE posts/<slug>/like/` |
| Saved | `POST/DELETE posts/<slug>/save/`, `GET saved/` |
| Comments | `GET/POST posts/<slug>/comments/`, `PATCH/DELETE comments/<id>/` |
| Users | `GET users/search/`, `GET users/<id>/`, `users/<id>/posts/`, `users/<id>/followers/`, `users/<id>/following/`, `POST/DELETE users/<id>/follow/` |
| AI | `POST ai/ask/`, `POST ai/writer/start/`, `POST ai/writer/decision/`, `POST ai/recommend/`, `GET ai/for-you/` |

The AI endpoints for Ask, Writer start/revise and Recommend stream **Server-Sent Events**.

### Frontend routes

| Route | Access | Page |
|---|---|---|
| `/` | Public | Post feed |
| `/posts/:slug` | Public | Post detail, likes, comments, Ask AI about this post |
| `/users/:id` | Public | Author profile and posts |
| `/login`, `/signup` | Public | Authentication |
| `/users` | Login | User search |
| `/my-posts`, `/posts/new`, `/posts/:slug/edit` | Login | Manage posts |
| `/saved` | Login | Saved posts |
| `/profile` | Login | Edit profile, followers and following |
| `/ask` | Login | Ask AI across all blogs |
| `/ai-writer` | Login | AI blog writer |
| `/recommend` | Login | Blog recommender and For You |

---

## Security design

- Secrets are read from `.env`, which is git-ignored. `DEBUG` defaults to `False`.
- Tokens are never readable by JavaScript. CSRF is verified manually for cookie-authenticated unsafe requests.
- Public pages use a soft-auth class, so an expired cookie never breaks a public page.
- Edit and delete querysets are limited to the owner, so other users' objects return 404.
- Public serializers expose no email or phone number.
- **AI safety:**
  - Filters such as "published only" and `post_id` are applied by server code, never by the LLM.
  - Blog text is treated as untrusted data inside prompts (prompt-injection hardening).
  - Answers are grounded in retrieved text, and a fixed "not discussed" message is used when nothing relevant is found.
  - The AI writer can write to the database through a single node, reachable only after an explicit approval. The author always comes from the server, never from the client or the model.
  - Conversation and draft thread IDs include the user ID, so users cannot read each other's sessions.

---

## Project structure

```
blogappliction/
├── blog_backend/blogapp/
│   ├── accounts/       custom user, cookie JWT auth, permissions, profile
│   ├── post/           posts, categories, tags
│   ├── likes/          like model and endpoints
│   ├── comments/       comments and replies
│   ├── follows/        follow system, public profiles, user search
│   ├── bookmarks/      saved posts
│   ├── ai_assistant/   vector store, Ask AI, AI writer, recommender
│   └── blogapp/        project settings and root urls
└── blog_frontend/blog-frontend/src/
    ├── api/            axios instance and streaming clients
    ├── app/            Redux store
    ├── features/       auth, posts, comments, follows, bookmarks slices
    ├── components/     reusable UI (PostCard, LikeButton, Comments, AskAi ...)
    └── pages/          route-level pages
```

---

## Roadmap

- Automated tests for the API and the agents
- Background job queue for indexing
- Markdown rendering for post content
- Notifications for follows, likes and comments
- Evaluation set for tuning the recommender relevance threshold