# Hacker News Pulse 

A minimal, lightning-fast, and responsive web client built for the public Hacker News API. This application provides a streamlined reading experience for tech stories, job openings, and polls, featuring real-time update notifications and optimized progressive loading.

##  Table of Contents
- [Features](#-features)
- [Architecture & Performance Optimizations](#%EF%B8%8F-architecture--performance-optimizations)
- [Tech Stack](#-tech-stack)
- [Getting Started](#-getting-started)
- [API Reference](#-api-reference)
- [Future Enhancements](#-future-enhancements)

---

## Features

###  Heterogeneous Content Feed
Supports and distinctively renders three main types of Hacker News entries with tailored layouts:
- **Stories:** Title, author, score, post time, external links, and total comment counts.
- **Jobs:** Job titles, companies, text descriptions, or external application links.
- **Polls:** Poll titles, authors, creation time, and live breakdown of poll options with scores.

### ⏱ Real-Time Live Data Updates
- Polls the official live endpoints at a regular cadence.
- Updates users at least every **5 seconds** when new items hit the registry.
- Displays non-intrusive UI banners/toasts indicating new content is available.
- Features a single-click "Merge Feed" mechanism to load new posts without breaking the user's scroll position.

###  Progressive & Sorted Loading
- All posts and comments are strictly ordered from **newest to oldest**.
- Lazy-loads content using performance-first event handling (Intersection Observer API / "Load More" anchors) to keep runtime memory light.

### Threaded Discussion Viewer
- Inline comment extraction mapped to parent IDs.
- *Optional Implementation Included:* Collapsible and expandable hierarchical nested sub-comment threads.

---

##  Architecture & Performance Optimizations

To remain respectful of the Hacker News API constraints and avoid device throttling, the application implements the following engineering patterns:

*   **In-Memory Caching:** Caches individual item payloads and resolved IDs locally to eliminate duplicate network requests.
*   **Request Batching:** Bundles concurrent item fetches during pagination routines to minimize HTTP handshake overhead.
*   **Debouncing & Throttling:** Strict throttling rules applied to user interactions, scroll handlers, and window resize events.
*   **Resilient Network Layer:** Graceful error-state UI with built-in exponential backoff retries for failed network requests.

---

##  Tech Stack

*   **Frontend Framework:** *[Insert framework here, e.g., React / Vue / Vanilla JS]*
*   **Styling:** *[Insert styling here, e.g., TailwindCSS / CSS Modules]*
*   **API Client:** Native Fetch API
*   **State Management/Polling:** *[Insert method here, e.g., Context API / Custom Hooks]*

---

##  Getting Started

### Prerequisites
Make sure you have Node.js installed on your machine:
```bash
node --version
```

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com
   cd hn-pulse
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the local development server:
   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` (or the terminal-assigned port) in your browser.

---

##  API Reference

This project leverages the official Firebase-backed [Hacker News API](https://github.com/HackerNews/API):


| Endpoint Purpose | Route |
| :--- | :--- |
| **Individual Item Lookup** | `/v0/item/<id>.json` |
| **New Stories List** | `/v0/newstories.json` |
| **Max Item ID Reference** | `/v0/maxitem.json` |
| **Live Item Updates** | `/v0/updates.json` |

---
