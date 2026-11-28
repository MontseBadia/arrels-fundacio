'use client';

import Link from 'next/link';
import React from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';

export interface Crumb {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  breadcrumbs: Crumb[];
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Badges o metadatos bajo el título. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}

/** Barra superior (menú + migas) y cabecera de página. */
export function PageHeader({ breadcrumbs, title, description, meta, actions }: PageHeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 h-4" />
        <Breadcrumb>
          <BreadcrumbList>
            {breadcrumbs.map((crumb, i) => {
              const last = i === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${i}`}>
                  <BreadcrumbItem className={last ? undefined : 'hidden md:block'}>
                    {last || !crumb.href ? (
                      <BreadcrumbPage className="max-w-[40ch] truncate">{crumb.label}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink asChild>
                        <Link href={crumb.href}>{crumb.label}</Link>
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!last && <BreadcrumbSeparator className="hidden md:block" />}
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </header>

      {(title || actions) && (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pb-2 pt-6 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 space-y-1.5">
            {title ? (
              <h1 className="font-editorial text-2xl font-bold leading-tight text-foreground sm:text-3xl">
                {title}
              </h1>
            ) : (
              <Skeleton className="h-8 w-64" />
            )}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
            {meta && <div className="flex flex-wrap items-center gap-2 pt-1">{meta}</div>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
    </>
  );
}

/** Contenedor de contenido con el mismo ancho que la cabecera. */
export function PageBody({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <main className={`mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 ${className}`}>
      {children}
    </main>
  );
}
