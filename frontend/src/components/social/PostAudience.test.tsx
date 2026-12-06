import { act, renderHook } from "@testing-library/react";
import { usePostComposer } from "./PostAudience";

test("a failed private submission stays private when the profile check resolves during the request", async () => {
  const { result, rerender } = renderHook<ReturnType<typeof usePostComposer>, { profilePublic: boolean | undefined }>(
    ({ profilePublic }) => usePostComposer(profilePublic),
    { initialProps: { profilePublic: undefined } },
  );
  const save = jest.fn(() => Promise.resolve());
  let rejectSave!: (error: Error) => void;
  save.mockReturnValueOnce(new Promise((_, reject) => { rejectSave = reject; }));
  let request!: Promise<void>;

  act(() => result.current.editDraft("A fixture draft"));
  act(() => {
    request = result.current.submit(save, "Couldn’t save.");
    void result.current.submit(save, "Couldn’t save.");
  });
  rerender({ profilePublic: true });
  expect(result.current).toMatchObject({ audience: "private", busy: true, audienceLocked: true });
  expect(save).toHaveBeenCalledTimes(1);

  await act(async () => {
    rejectSave(new Error("Fixture request failed"));
    await request;
  });
  expect(result.current).toMatchObject({
    audience: "private", busy: false, audienceLocked: false, draft: "A fixture draft", error: "Fixture request failed",
  });

  await act(() => result.current.submit(save, "Couldn’t save."));
  expect(save.mock.calls).toEqual([
    [{ body: "A fixture draft", audience: "private" }],
    [{ body: "A fixture draft", audience: "private" }],
  ]);
});
