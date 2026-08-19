"use client";

import { useState, useEffect } from "react";
import { BookOpen, ChevronDown, ChevronUp, Search } from "lucide-react";

interface TocItem {
  id: string;
  title: string;
  level: number;
}

export default function UsageGuidePage() {
  const [content, setContent] = useState("");
  const [toc, setToc] = useState<TocItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set()
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/usage-guide")
      .then((res) => res.text())
      .then((text) => {
        setContent(text);
        const headings = extractHeadings(text);
        setToc(headings);
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });
  }, []);

  const extractHeadings = (markdown: string): TocItem[] => {
    const lines = markdown.split("\n");
    const headings: TocItem[] = [];
    lines.forEach((line) => {
      const match = line.match(/^(#{1,3})\s+(.+)/);
      if (match) {
        const level = match[1].length;
        const title = match[2].trim();
        const id = title
          .replace(/[^\u0600-\u06FF\w\s-]/g, "")
          .replace(/\s+/g, "-")
          .toLowerCase();
        headings.push({ id, title, level });
      }
    });
    return headings;
  };

  const renderMarkdown = (markdown: string) => {
    const lines = markdown.split("\n");
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeContent = "";

    lines.forEach((line, index) => {
      if (line.startsWith("```")) {
        if (inCodeBlock) {
          elements.push(
            <pre
              key={`code-${index}`}
              className="bg-muted p-4 rounded-lg overflow-x-auto my-4 text-sm font-mono"
            >
              <code>{codeContent.trim()}</code>
            </pre>
          );
          codeContent = "";
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
        }
        return;
      }

      if (inCodeBlock) {
        codeContent += line + "\n";
        return;
      }

      if (line.startsWith("# ")) {
        const id = line
          .slice(2)
          .replace(/[^\u0600-\u06FF\w\s-]/g, "")
          .replace(/\s+/g, "-")
          .toLowerCase();
        elements.push(
          <h1
            key={index}
            id={id}
            className="text-3xl font-bold text-foreground mt-8 mb-4"
          >
            {line.slice(2)}
          </h1>
        );
      } else if (line.startsWith("## ")) {
        const id = line
          .slice(3)
          .replace(/[^\u0600-\u06FF\w\s-]/g, "")
          .replace(/\s+/g, "-")
          .toLowerCase();
        elements.push(
          <h2
            key={index}
            id={id}
            className="text-2xl font-bold text-foreground mt-6 mb-3"
          >
            {line.slice(3)}
          </h2>
        );
      } else if (line.startsWith("### ")) {
        const id = line
          .slice(4)
          .replace(/[^\u0600-\u06FF\w\s-]/g, "")
          .replace(/\s+/g, "-")
          .toLowerCase();
        elements.push(
          <h3
            key={index}
            id={id}
            className="text-xl font-semibold text-foreground mt-4 mb-2"
          >
            {line.slice(4)}
          </h3>
        );
      } else if (line.startsWith("- ")) {
        elements.push(
          <li key={index} className="text-foreground mr-4 mb-1 list-disc">
            {formatInlineCode(line.slice(2))}
          </li>
        );
      } else if (line.match(/^\d+\.\s/)) {
        elements.push(
          <li
            key={index}
            className="text-foreground mr-4 mb-1 list-decimal"
          >
            {formatInlineCode(line.replace(/^\d+\.\s/, ""))}
          </li>
        );
      } else if (line.startsWith("| ")) {
        elements.push(
          <div
            key={index}
            className="bg-muted px-4 py-2 text-sm font-mono border-b"
          >
            {line}
          </div>
        );
      } else if (line.trim() === "---") {
        elements.push(
          <hr key={index} className="my-6 border-border" />
        );
      } else if (line.trim() === "") {
        elements.push(<div key={index} className="h-2" />);
      } else {
        elements.push(
          <p key={index} className="text-foreground mb-2 leading-relaxed">
            {formatInlineCode(line)}
          </p>
        );
      }
    });

    return elements;
  };

  const formatInlineCode = (text: string) => {
    const parts = text.split(/(`[^`]+`)/);
    return parts.map((part, i) => {
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={i}
            className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
  };

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const filteredToc = toc.filter(
    (item) =>
      !searchTerm || item.title.includes(searchTerm)
  );

  const topLevelSections = toc.filter((h) => h.level === 1 || h.level === 2);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <BookOpen className="w-12 h-12 mx-auto text-muted-foreground animate-pulse" />
          <p className="mt-4 text-muted-foreground">جاري تحميل الدليل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <BookOpen className="w-8 h-8" />
            دليل استخدام النظام
          </h1>
          <p className="text-muted-foreground">
            دليل شامل لاستخدام نظام إدارة السوبر ماركت
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Table of Contents */}
        <div className="lg:col-span-1">
          <div className="bg-card rounded-xl shadow-sm p-4 sticky top-24">
            <h3 className="font-semibold text-foreground mb-3">
              فهرس المحتويات
            </h3>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="بحث في الفهرس..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <nav className="space-y-1 max-h-[60vh] overflow-y-auto">
              {filteredToc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={`block px-2 py-1.5 text-sm rounded-md hover:bg-accent transition-colors ${
                    item.level === 1
                      ? "font-bold text-foreground"
                      : item.level === 2
                      ? "font-medium text-foreground mr-2"
                      : "text-muted-foreground mr-4"
                  }`}
                >
                  {item.title}
                </a>
              ))}
            </nav>
          </div>
        </div>

        {/* Content */}
        <div className="lg:col-span-3">
          <div className="bg-card rounded-xl shadow-sm p-8">
            {renderMarkdown(content)}
          </div>
        </div>
      </div>
    </div>
  );
}
