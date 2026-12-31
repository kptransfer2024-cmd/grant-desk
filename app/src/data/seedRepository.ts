import evidence from './seed/evidence.json';
import opportunities from './seed/opportunities.json';
import posts from './seed/posts.json';
import projects from './seed/projects.json';
import sources from './seed/sources.json';
import watchlist from './seed/watchlist.json';
import type { SourceCollector } from '../adapters/contracts';
import type { Seed } from '../domain/types';
import { parseSeed } from './validation';

/** Reads the reviewed JSON bundled with the app. It collects nothing from the web. */
export class StaticSeedCollector implements SourceCollector {
  collect(): Seed {
    return parseSeed({ opportunities, evidence, projects, sources, posts, watchlist });
  }
}
