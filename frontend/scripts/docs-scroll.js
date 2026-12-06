const scrollRegions = [...document.querySelectorAll("[data-docs-scroll]")].map((region, index) => {
  const hint = document.createElement("p");
  hint.id = `scroll-hint-${index + 1}`;
  hint.className = "scroll-hint";
  hint.textContent = region.matches("pre") ? "Scroll to read the full example." : "Scroll for more columns.";
  hint.hidden = true;
  region.before(hint);
  return { region, hint };
});

function updateScrollRegions() {
  for (const { region, hint } of scrollRegions) {
    const overflowing = region.scrollWidth > region.clientWidth;
    hint.hidden = !overflowing;
    if (overflowing) {
      region.tabIndex = 0;
      region.setAttribute("role", "region");
      region.setAttribute("aria-label", region.dataset.docsScroll);
      region.setAttribute("aria-describedby", hint.id);
    } else {
      region.removeAttribute("tabindex");
      region.removeAttribute("role");
      region.removeAttribute("aria-label");
      region.removeAttribute("aria-describedby");
    }
  }
}

if (scrollRegions.length && "ResizeObserver" in window) {
  const observer = new ResizeObserver(updateScrollRegions);
  for (const { region } of scrollRegions) {
    observer.observe(region);
    if (region.firstElementChild) { observer.observe(region.firstElementChild); }
  }
}
updateScrollRegions();
