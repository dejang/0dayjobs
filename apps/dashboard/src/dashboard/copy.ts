export interface DashboardCopy {
  product: string;
  sidebar: string;
  jobs: string;
  emptyTitle: string;
  emptyHelp: string;
}

/** Every word on the dashboard. */
export class DashboardCopyBuilder {
  #copy: DashboardCopy = {
    product: '0dayjobs',
    sidebar: 'Main',
    jobs: 'Jobs',
    emptyTitle: 'No jobs yet',
    emptyHelp: 'New roles will appear here.',
  };

  copy(copy: Partial<DashboardCopy>): this {
    this.#copy = { ...this.#copy, ...copy };
    return this;
  }

  build(): DashboardCopy {
    return this.#copy;
  }
}
