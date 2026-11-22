---
name: gemini-art-queue
description: Use when requesting images or videos from Gemini: queue, prioritise and log them.
---

# gemini-art-queue

Add items to `art/queue.yaml`: {id, priority P0-P3, purpose (product|promo), prompt, references (approved files only), aspect, owner}. Keep the 80/20 product/promo split. gemini-operator runs the queue once per quota window; art-director reviews; results go to `docs/art/concepts/` + PROVENANCE.
