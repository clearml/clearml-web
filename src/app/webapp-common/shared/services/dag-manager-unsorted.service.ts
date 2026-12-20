import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { maxInArray } from '@common/shared/utils/helpers.util';

/**
 * Replaces @ngneat/dag, which was unmaintained and pinned an exact peer on
 * @angular/platform-browser-dynamic 13.3.5 -- dragging Angular 13 into the dependency tree
 * next to Angular 22. Only the state container below and `convertArrayToDagModel` were ever
 * used from it, and the library's own `convertArrayToDagModel` was already replaced here
 * because it crashed on unsorted input.
 */
export interface DagModelItem {
  stepId: number;
  parentIds: number[];
  branchPath: number;
}

@Injectable({
  providedIn: 'root'
})
export class DagManagerUnsortedService<T extends DagModelItem> {
  private dagModel = new BehaviorSubject<T[][]>(null);
  dagModel$: Observable<T[][]> = this.dagModel.asObservable();

  setNewItemsArrayAsDagModel(itemsArray: T[]) {
    this.dagModel.next(this.convertArrayToDagModel(itemsArray));
  }

  getSingleDimensionalArrayFromModel(): T[] {
    return (this.dagModel.getValue() ?? []).flat();
  }

  convertArrayToDagModel(itemsArray: T[]): T[][] {
    const result: T[][] = [];
    const nodeLevels = new Map<number, number>();
    const nodeChildren = new Map<number, number[]>();

    // Initialize nodeChildren
    itemsArray.forEach(item => {
      item.parentIds.forEach(pid => {
        if (!nodeChildren.has(pid)) {
          nodeChildren.set(pid, []);
        }
        nodeChildren.get(pid).push(item.stepId);
      });
    });

    // Function to assign levels
    const assignLevels = (item: T, currentLevel: number) => {
      const existingLevel = nodeLevels.get(item.stepId);
      if (existingLevel === undefined || existingLevel < currentLevel) {
        nodeLevels.set(item.stepId, currentLevel);
        const parents = itemsArray.filter(i => item.parentIds.includes(i.stepId));
        parents.forEach(parent => {
          assignLevels(parent, currentLevel + 1);
        });
      }
    };

    // Start from leaf nodes and work upwards
    itemsArray.forEach(item => {
      if (!nodeChildren.has(item.stepId)) {
        assignLevels(item, 0);
      }
    });

    // Sort nodes by level and position them
    const maxLevel = maxInArray(Array.from(nodeLevels.values()));
    itemsArray.forEach(item => {
      const level = maxLevel - nodeLevels.get(item.stepId);
      if (!result[level]) {
        result[level] = [];
      }
      result[level].push(item);
    });

    return result;
  }
}
