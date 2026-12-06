import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { SearchCombobox } from "./SearchCombobox";

test("keeps focus in the input and reopens a dismissed list with the arrow keys", () => {
  const onSelect = jest.fn();
  render(<SearchCombobox
    value="bos"
    onChange={jest.fn()}
    label="Search teams"
    placeholder="Search teams"
    className=""
    status="No matching teams."
    options={[
      { id: "celtics", result: "celtics", title: "Boston Celtics", detail: "NBA", kind: "Team" },
      { id: "bruins", result: "bruins", title: "Boston Bruins", detail: "NHL", kind: "Team" },
    ]}
    onSelect={onSelect}
  />);
  const input = screen.getByRole("combobox", { name: "Search teams" });
  act(() => input.focus());
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(input).not.toHaveAttribute("aria-activedescendant");

  fireEvent.keyDown(input, { key: "ArrowUp" });
  const listbox = screen.getByRole("listbox");
  const active = within(listbox).getByRole("option", { selected: true });
  expect(active).toHaveTextContent("Boston Bruins");
  expect(input).toHaveAttribute("aria-activedescendant", active.id);
  expect(input).toHaveFocus();
  expect(within(listbox).queryByRole("button")).toBeNull();

  fireEvent.keyDown(input, { key: "Enter" });
  expect(onSelect).toHaveBeenCalledWith("bruins");
  expect(input).toHaveAttribute("aria-expanded", "false");
});
