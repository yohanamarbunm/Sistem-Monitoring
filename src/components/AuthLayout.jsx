import React from "react";

export default function AuthLayout({
  icon: Icon,
  logo,
  title,
  subtitle,
  footer,
  children,
  backgroundImage,
}) {
  return (
    <div
      className={`relative isolate min-h-screen flex items-center justify-center px-4 ${backgroundImage ? "bg-slate-950" : "bg-background"}`}
    >
      {backgroundImage && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0 bg-cover bg-center opacity-80"
            style={{ backgroundImage: `url("${backgroundImage}")` }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 z-0 bg-gradient-to-b from-slate-950/30 via-slate-950/50 to-slate-950/65"
          />
        </>
      )}
      <div className="relative z-10 w-full max-w-md py-10">
        <p className="mb-8 text-center font-bold text-4xl text-highlight">
          SISHUM
          <span
            className={`block text-sm font-normal mt-2 ${backgroundImage ? "text-white/100" : "text-muted-foreground"}`}
          >
            Sistem Informasi Monitoring Kehumasan
          </span>
        </p>
        <div className="text-center mb-10">
          {logo ? (
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white p-2 shadow-md mb-4">
              <img
                src={logo}
                alt="Logo RSUP H. Adam Malik"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary mb-4">
              <Icon className="w-7 h-7 text-primary-foreground" aria-hidden="true" />
            </div>
          )}
          <h1
            className={`text-3xl font-bold tracking-tight ${backgroundImage ? "text-white" : "text-foreground"}`}
          >
            {title}
          </h1>
          {subtitle && (
            <p className={`mt-2 ${backgroundImage ? "text-white/80" : "text-muted-foreground"}`}>
              {subtitle}
            </p>
          )}
        </div>
        <div
          className={`rounded-lg shadow-sm p-8 ${backgroundImage ? "border border-white/30 bg-card/95 backdrop-blur-md" : "border border-border bg-card"}`}
        >
          {children}
        </div>
        {footer && (
          <p
            className={`text-center text-sm mt-6 ${backgroundImage ? "text-white/80" : "text-muted-foreground"}`}
          >
            {footer}
          </p>
        )}
      </div>
    </div>
  );
}
