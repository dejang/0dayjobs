export interface LandingLinks {
  repository: string;
  issues: string;
  license: string;
}

/** Where the landing page's outside links go. Every address follows from the repository's. */
export class LandingLinksBuilder {
  constructor(private readonly repository = 'https://github.com/dejang/0dayjobs') {}

  build(): LandingLinks {
    return {
      repository: this.repository,
      issues: this.repository + '/issues',
      license: this.repository + '/blob/main/LICENSE',
    };
  }
}
