### Added

- A search's results can be summarized: a small language model in the
  reader's browser reads the first five and writes a short answer that
  links what it cites. Off unless a site's `views.yaml` sets
  `search: {synthesis: {fields: [...]}}`. A reader needs WebGPU, and
  downloads 1.4 GB from huggingface.co the first time they ask for one.
