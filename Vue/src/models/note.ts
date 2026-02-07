import type { BaseRecord } from './base.model';

export interface Note extends BaseRecord {
  title: string;
  content: string;
  user: string;
}
