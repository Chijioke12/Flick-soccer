// Custom scrollIntoView implementation compatible with KaiOS / Firefox 48
export function scrollIntoViewCustom(container, targetEl, padding = 4) {
  if (!container || !targetEl) return;

  const containerRect = container.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();

  const overTop = targetRect.top - (containerRect.top + padding);
  const overBottom = targetRect.bottom - (containerRect.bottom - padding);

  if (overTop < 0) {
    container.scrollTop = Math.max(0, container.scrollTop + overTop);
  } else if (overBottom > 0) {
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    container.scrollTop = Math.min(maxScroll, container.scrollTop + overBottom);
  }
}
