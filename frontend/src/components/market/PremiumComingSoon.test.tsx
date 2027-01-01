import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PremiumComingSoon } from "./PremiumComingSoon";

const mockSet = jest.fn((interested: boolean) => Promise.resolve({ interested }));
jest.mock("../../lib/api", () => ({ api: { premiumInterest: () => Promise.resolve({ interested: false }), setPremiumInterest: (interested: boolean) => mockSet(interested) } }));

test("says coming soon and only offers a notification", async () => {
  render(<QueryClientProvider client={new QueryClient()}><PremiumComingSoon /></QueryClientProvider>);
  expect(screen.getByRole("heading", { name: "Coming Soon" })).toBeInTheDocument();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Notify me" }));
  expect(await screen.findByRole("button", { name: "Notification on" })).toHaveAttribute("aria-pressed", "true");
  expect(mockSet).toHaveBeenCalledWith(true);
});
