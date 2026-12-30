export function BrandMark({
  variant = "dark",
  size = "md",
}: {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
}) {
  const boxSize =
    size === "sm" ? "h-7 w-7" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const bg =
    variant === "light"
      ? "bg-[#F6F5F1] text-[#121C18]"
      : "bg-[#121C18] text-[#F6F5F1]";

  return (
    <div
      className={`inline-flex ${boxSize} shrink-0 items-center justify-center rounded-lg ${bg}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-[58%] w-[58%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="3"
          y="3"
          width="7.5"
          height="7.5"
          rx="1.75"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        <rect
          x="13.5"
          y="3"
          width="7.5"
          height="7.5"
          rx="1.75"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        <rect
          x="3"
          y="13.5"
          width="7.5"
          height="7.5"
          rx="1.75"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        <path
          d="M14 17.25L16.3 19.5L21 14.5"
          stroke="#10B981"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
