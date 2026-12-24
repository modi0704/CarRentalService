"use client";

import { useRef, useState } from "react";
import { buttonStyle, SubmitButton } from "@/components/button";
import { CopyButton } from "@/components/copy-button";
import { Notice } from "@/components/notice";
import { SmallIcon } from "@/components/small-icon";
import { sendReceipt } from "@/lib/booking/actions";
import { methods } from "@/lib/booking/money";
import type { WayToPay } from "@/lib/booking/shop";
import { formatPeso } from "@/lib/money";
import { shrink } from "@/lib/picture";
import { Pick } from "../pick";

/** Where to send the money, and sending the receipt. */
export function PayBox({ ways, amount }: { ways: WayToPay[]; amount: number }) {
  const [picked, setPicked] = useState(ways[0].method);
  const [receipt, setReceipt] = useState<{ file: Blob; url: string }>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const way = ways.find((one) => one.method === picked) ?? ways[0];
  const by = way.method === "bank" ? "bank transfer" : methods[way.method];

  const choose = async (picture: File) => {
    setProblem(undefined);
    setBusy(true);
    try {
      const file = await shrink(picture, "photo");
      if (receipt) URL.revokeObjectURL(receipt.url);
      setReceipt({ file, url: URL.createObjectURL(file) });
    } catch {
      setProblem("This file can't be opened. Choose a JPG or PNG picture.");
    }
    setBusy(false);
  };

  const send = async () => {
    setProblem(undefined);
    const form = new FormData();
    form.set("how", way.method);
    form.set("receipt", receipt!.file, "receipt.jpg");
    const result = await sendReceipt(form).catch(() => ({ problem: "Not sent yet. Check your internet, then try again." }));
    if ("done" in result && result.done) window.scrollTo(0, 0);
    else setProblem(result.problem);
  };

  return (
    <form action={send} className="space-y-4">
      <h2 className="text-section">
        Send {formatPeso(amount)} by {by}
      </h2>
      {ways.length > 1 && (
        <Pick
          label="How do you want to pay?"
          options={Object.fromEntries(ways.map(({ method }) => [method, methods[method]]))}
          value={way.method}
          onChange={setPicked}
        />
      )}
      <div className="flex flex-wrap items-center gap-4">
        {way.qr && (
          // eslint-disable-next-line @next/next/no-img-element -- already made small before upload
          <img
            src={way.qr}
            alt={`${methods[way.method]} QR code`}
            className="size-36 rounded-field border border-line bg-white object-contain"
          />
        )}
        <div className="min-w-32 flex-1">
          {way.bank && <p className="font-semibold break-words">{way.bank}</p>}
          <p className="text-row break-words text-grey">{way.name}</p>
          {way.number && (
            <>
              <p className="text-card break-words">
                {way.method === "bank" ? way.number : way.number.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3")}
              </p>
              <div className="-ml-3">
                <CopyButton text={way.number.replace(/\D/g, "")}>Copy number</CopyButton>
              </div>
            </>
          )}
          {way.qr && (
            <a
              href={`${way.qr}?download=${way.method}-qr${way.qr.slice(way.qr.lastIndexOf("."))}`}
              className="-ml-3 flex min-h-11 w-fit items-center rounded-field px-3 text-row font-bold text-brand-strong hover:bg-brand-soft"
            >
              Save QR code
            </a>
          )}
        </div>
      </div>

      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Receipt"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so the same file can be chosen again
          if (file) choose(file);
        }}
      />
      {receipt ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture on this phone */}
          <img
            src={receipt.url}
            alt="Your receipt"
            className="max-h-80 w-full rounded-field border border-line bg-page object-contain"
          />
          <SubmitButton className="w-full">Send receipt</SubmitButton>
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className={buttonStyle("second", "w-full")}
          >
            Choose another picture
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className={buttonStyle("main", "w-full")}
        >
          <SmallIcon name="upload" className="size-4" />
          <span role="status">{busy ? "Please wait…" : "Upload receipt"}</span>
        </button>
      )}
      {problem ? (
        <Notice look="error">{problem}</Notice>
      ) : (
        <p className="text-row text-grey">
          {receipt
            ? "Check that the amount and the reference number are easy to read."
            : "Paid already? Upload a screenshot or photo of the receipt. Only the shop can see it."}
        </p>
      )}
    </form>
  );
}
