import PocketBase, { type BaseModel } from 'pocketbase';
import { pb } from './pocketbase';

export interface ListOptions {
  expand?: string;
  filter?: string;
  sort?: string;
}

export interface GetOptions {
  expand?: string;
}

export class PocketbaseService {
  constructor(private readonly client: PocketBase) {}

  async create<T>(collectionName: string, item: Partial<T>): Promise<T> {
    return this.client.collection(collectionName).create(item) as Promise<T>;
  }

  async update<T extends BaseModel>(collectionName: string, item: T): Promise<T> {
    return this.client.collection(collectionName).update(item.id, item) as Promise<T>;
  }

  async getAll<T>(collectionName: string, options?: ListOptions): Promise<T[]> {
    return this.client.collection(collectionName).getFullList(options) as Promise<T[]>;
  }

  async getOne<T>(collectionName: string, id: string, options?: GetOptions): Promise<T> {
    return this.client.collection(collectionName).getOne(id, options) as Promise<T>;
  }

  async delete(collectionName: string, id: string): Promise<boolean> {
    await this.client.collection(collectionName).delete(id);
    return true;
  }
}

export const pocketbaseService = new PocketbaseService(pb);
