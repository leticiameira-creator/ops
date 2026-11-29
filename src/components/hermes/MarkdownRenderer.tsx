"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

export function MarkdownRenderer({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-xs sm:text-[13px] leading-relaxed text-[#E4E4E7] space-y-2 break-words",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-sm font-semibold text-[#F4F4F5] mt-2 mb-1">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-sm font-semibold text-[#F4F4F5] mt-2 mb-1">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-[13px] font-semibold text-[#F4F4F5] mt-1.5 mb-1">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[#F4F4F5]">{children}</strong>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-4 space-y-1 text-[#A1A1AA]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-4 space-y-1 text-[#A1A1AA]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-snug">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-white/25 bg-[#18181B] px-3 py-1.5 rounded-r-md text-[#A1A1AA]">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto rounded-lg border border-white/[0.08]">
              <table className="w-full text-left text-[11px] border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[#18181B] text-[#A1A1AA]">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-white/[0.08] px-2.5 py-1.5 font-medium whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-white/[0.06] px-2.5 py-1.5 text-[#E4E4E7]">
              {children}
            </td>
          ),
          code: ({ className: codeClass, children }) => {
            const text = String(children ?? "");
            const isBlock =
              Boolean(codeClass?.includes("language-")) || text.includes("\n");
            if (isBlock) {
              return (
                <code className="block rounded-lg border border-white/[0.08] bg-[#0A0A0B] p-2.5 font-mono text-[11px] text-[#10B981] overflow-x-auto">
                  {children}
                </code>
              );
            }
            return (
              <code className="rounded bg-[#18181B] border border-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] text-[#F4F4F5]">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-1.5">{children}</pre>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-[#10B981] underline decoration-[#10B981]/40 hover:text-[#34D399]"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
