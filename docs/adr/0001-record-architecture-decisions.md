# 1. Record architecture decisions

Date: 2026-11-08

## Status

Accepted

## Context

Design choices in this project (data model, concurrency control, workflow, streaming) have
trade-offs that are easy to forget. We want a durable, reviewable record of why they were made.

## Decision

We keep Architecture Decision Records in `docs/adr/`, one Markdown file per decision, numbered
sequentially (`NNNN-short-title.md`). Each record has: Title, Date, Status (Proposed, Accepted,
Superseded by NNNN), Context, Decision and Consequences. Records are immutable once accepted;
a changed decision gets a new record that supersedes the old one.

## Consequences

New contributors can see the reasoning behind the design. Writing a record adds a small
overhead to each significant decision.
