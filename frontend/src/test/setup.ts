import "@testing-library/jest-dom";

// jsdom exposes the dialog element but leaves its native modal methods unimplemented.
if (!Object.hasOwn(HTMLDialogElement.prototype, "showModal")) {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
}
