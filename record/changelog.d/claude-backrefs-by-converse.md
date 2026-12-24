### Changed

- A document page lists its links under how each reads from that document:
  an inbound `extends` appears as "Extended by", the converse the record
  declares, beside the document's own relations (luria ADR-174). Only a link
  whose relation declares no converse stays under "Linked from".
- `links.<k>.parquet` carries `reading` and `label` for every row, and the
  record server's `links` tool returns each link's `reading`.
