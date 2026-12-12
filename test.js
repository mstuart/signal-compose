import test from "ava";
import { allSignals, anySignal, timeoutSignal } from "./index.js";

const delay = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

// AnySignal tests

test("anySignal aborts when first signal aborts", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const signal = anySignal([controller1.signal, controller2.signal]);

  t.false(signal.aborted);

  controller1.abort(new Error("first"));

  t.true(signal.aborted);
  t.is(signal.reason.message, "first");
});

test("anySignal aborts when second signal aborts", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const signal = anySignal([controller1.signal, controller2.signal]);

  controller2.abort(new Error("second"));

  t.true(signal.aborted);
  t.is(signal.reason.message, "second");
});

test("anySignal with pre-aborted signal returns aborted signal", (t) => {
  const controller1 = new AbortController();
  controller1.abort(new Error("already"));

  const controller2 = new AbortController();

  const signal = anySignal([controller1.signal, controller2.signal]);

  t.true(signal.aborted);
  t.is(signal.reason.message, "already");
});

test("anySignal works with single signal", (t) => {
  const controller = new AbortController();
  const signal = anySignal([controller.signal]);

  t.false(signal.aborted);

  controller.abort(new Error("solo"));

  t.true(signal.aborted);
});

test("anySignal works with three signals", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();
  const controller3 = new AbortController();

  const signal = anySignal([
    controller1.signal,
    controller2.signal,
    controller3.signal,
  ]);

  t.false(signal.aborted);

  controller3.abort(new Error("third"));

  t.true(signal.aborted);
  t.is(signal.reason.message, "third");
});

test("anySignal preserves the abort reason", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const signal = anySignal([controller1.signal, controller2.signal]);

  const reason = new Error("custom reason");
  controller1.abort(reason);

  t.is(signal.reason.message, "custom reason");
});

// AllSignals tests

test("allSignals does not abort when only one signal aborts", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const signal = allSignals([controller1.signal, controller2.signal]);

  controller1.abort(new Error("first"));

  t.false(signal.aborted);
});

test("allSignals aborts when all signals abort", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const signal = allSignals([controller1.signal, controller2.signal]);

  controller1.abort(new Error("first"));
  t.false(signal.aborted);

  controller2.abort(new Error("second"));
  t.true(signal.aborted);
});

test("allSignals reason is from the last signal to abort", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();

  const signal = allSignals([controller1.signal, controller2.signal]);

  controller1.abort(new Error("first"));
  controller2.abort(new Error("last"));

  t.is(signal.reason.message, "last");
});

test("allSignals with some pre-aborted signals", (t) => {
  const controller1 = new AbortController();
  controller1.abort(new Error("pre-aborted"));

  const controller2 = new AbortController();

  const signal = allSignals([controller1.signal, controller2.signal]);

  t.false(signal.aborted);

  controller2.abort(new Error("now all"));

  t.true(signal.aborted);
});

test("allSignals with all pre-aborted signals", (t) => {
  const controller1 = new AbortController();
  controller1.abort(new Error("first"));

  const controller2 = new AbortController();
  controller2.abort(new Error("second"));

  const signal = allSignals([controller1.signal, controller2.signal]);

  t.true(signal.aborted);
});

test("allSignals with three signals", (t) => {
  const controller1 = new AbortController();
  const controller2 = new AbortController();
  const controller3 = new AbortController();

  const signal = allSignals([
    controller1.signal,
    controller2.signal,
    controller3.signal,
  ]);

  controller1.abort();
  t.false(signal.aborted);

  controller2.abort();
  t.false(signal.aborted);

  controller3.abort(new Error("final"));
  t.true(signal.aborted);
});

test("allSignals with single signal", (t) => {
  const controller = new AbortController();
  const signal = allSignals([controller.signal]);

  t.false(signal.aborted);

  controller.abort(new Error("only"));
  t.true(signal.aborted);
});

test("allSignals handles the same signal more than once", (t) => {
  const controller = new AbortController();
  const signal = allSignals([controller.signal, controller.signal]);

  controller.abort(new Error("shared"));

  t.true(signal.aborted);
  t.is(signal.reason.message, "shared");
});

test("empty signal iterables follow any and all semantics", (t) => {
  t.false(anySignal(new Set()).aborted);
  t.true(allSignals(new Set()).aborted);
});

test("composes nonempty one-shot generators", (t) => {
  const first = new AbortController();
  const second = new AbortController();
  function* inputs() {
    yield first.signal;
    yield second.signal;
  }

  const either = anySignal(inputs());
  const both = allSignals(inputs());
  t.false(either.aborted);
  t.false(both.aborted);

  const firstReason = new Error("first");
  first.abort(firstReason);
  t.is(either.reason, firstReason);
  t.false(both.aborted);

  const secondReason = new Error("second");
  second.abort(secondReason);
  t.is(both.reason, secondReason);
  t.is(either.reason, firstReason);
});

test("already-aborted inputs select reasons in distinct iteration order", (t) => {
  const first = new Error("first");
  const second = new Error("second");
  const a = AbortSignal.abort(first);
  const b = AbortSignal.abort(second);

  t.is(anySignal([a, b, a]).reason, first);
  t.is(allSignals([a, b, a]).reason, second);
});

// TimeoutSignal tests

test("timeoutSignal aborts on timeout", async (t) => {
  const controller = new AbortController();
  const signal = timeoutSignal(controller.signal, 20);

  t.false(signal.aborted);

  await delay(50);

  t.true(signal.aborted);
  t.is(signal.reason.message, "Timeout");
});

test("timeoutSignal aborts on signal before timeout", (t) => {
  const controller = new AbortController();
  const signal = timeoutSignal(controller.signal, 5000);

  t.false(signal.aborted);

  controller.abort(new Error("manual"));

  t.true(signal.aborted);
  t.is(signal.reason.message, "manual");
});

test("timeoutSignal with pre-aborted signal returns aborted signal", (t) => {
  const controller = new AbortController();
  controller.abort(new Error("already"));

  const signal = timeoutSignal(controller.signal, 5000);

  t.true(signal.aborted);
  t.is(signal.reason.message, "already");
});

test("timeoutSignal returns an AbortSignal", (t) => {
  const controller = new AbortController();
  const signal = timeoutSignal(controller.signal, 1000);

  t.true(signal instanceof AbortSignal);
  controller.abort();
});

test("timeoutSignal preserves signal reason", (t) => {
  const controller = new AbortController();
  const signal = timeoutSignal(controller.signal, 5000);

  const reason = new Error("custom");
  controller.abort(reason);

  t.is(signal.reason, reason);
});

test('timeoutSignal timeout reason is Error("Timeout")', async (t) => {
  const controller = new AbortController();
  const signal = timeoutSignal(controller.signal, 10);

  await delay(30);

  t.true(signal.aborted);
  t.true(signal.reason instanceof Error);
  t.is(signal.reason.message, "Timeout");
  const { reason } = signal;
  controller.abort(new Error("later"));
  t.is(signal.reason, reason);
});

test("anySignal removes the remaining input listener once", (t) => {
  const first = new AbortController();
  const second = new AbortController();
  let removes = 0;
  const remove = second.signal.removeEventListener.bind(second.signal);
  second.signal.removeEventListener = (...arguments_) => {
    removes += 1;
    remove(...arguments_);
  };

  const result = anySignal([first.signal, second.signal]);
  result.addEventListener("abort", () => second.abort("second"));
  first.abort("first");

  t.is(result.reason, "first");
  t.is(removes, 1);
});
