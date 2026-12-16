<script setup>
defineProps({ name: String, size: { type: Number, default: 20 } })
const paths = {
  book: 'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14',
  play: 'M6 5.5a1.4 1.4 0 0 1 2.2-1.2l11 6.5a1.4 1.4 0 0 1 0 2.4l-11 6.5A1.4 1.4 0 0 1 6 18.5Z',
  pen: 'm15 5 4 4M4 16 17 3c2-2 6 2 4 4L8 20l-5 1 1-5ZM13 20h8',
  right: 'm9 6 6 6-6 6',
  bar: 'M3 3v17a1 1 0 0 0 1 1h17M8 16v-5m5 5V5m5 11V8',
  cube: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  count: 'M6 2.5h12q2 0 2 2v15q0 2-2 2H6q-2 0-2-2v-15q0-2 2-2ZM8 7h8M8 11h.1m3.9 0h.1m3.9 0h.1M8 14.5h.1m3.9 0h.1m3.9 0V18M8 18h.1m3.9 0h.1',
  logic: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4m-6 4v-4h12v4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  repeat: 'M20 9a8.5 8.5 0 0 0-14-3L3 9m0-5v5h5M4 15a8.5 8.5 0 0 0 14 3l3-3m0 5v-5h-5',
  hall: 'M2 9h20L12 3 2 9Zm3 3v5m5-5v5m4-5v5m5-5v5M3 20h18',
  bulb: 'M9 17v-1C9 14 5 13 5 9a7 7 0 0 1 14 0c0 4-4 5-4 7v1H9Zm1 4h4m-2-4v-5m-2-2 2 2 2-2',
  tile: 'M3 3h7v7H3zM14 14h7v7h-7zM17.5 2.5l4 4-4 4-4-4zM10 17.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  bolt: 'M13 2 4 14h7l-1 8 10-12h-8l1-8Z',
  compare: 'M12 3v18m-3-5H6q-2 0-2-2V7m0 0 3 3M4 7l-2 3m13-2h3q2 0 2 2v7m0 0-3-3m3 3 2-3',
  doc: 'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6m-6 4h4',
  list: 'M4 5h.2M4 12h.2M4 19h.2M9 5h11M9 12h11M9 19h11',
  grid: 'M3 4h18v16H3zM3 10h18m-12 0v10',
  trend: 'M3 18 10 11l4 4 7-9m-6 0h6v6',
}
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
