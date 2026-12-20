import {badgesInView, groupsInView, taskAttribution, TaskInView} from './replica-attribution';

const main = (id: string): TaskInView => ({id, name: 'serving', app_instance: id, replica: false});
const replica = (id: string, mainId: string, number?: number): TaskInView =>
  ({id, name: 'serving', app_instance: mainId, replica: true, replica_number: number});
// the worker of an app that runs its own controller: not a replica, attributed to its instance
const worker = (id: string, instanceId: string): TaskInView => ({id, name: 'serving worker', app_instance: instanceId, replica: false});
const plain = (id: string): TaskInView => ({id, name: 'other'});

describe('replica attribution', () => {
  it('counts the rows of each app instance and finds the main in view', () => {
    const groups = groupsInView([main('m'), replica('r1', 'm', 1), replica('r2', 'other', 2), plain('p')]);
    expect(groups.size.get('m')).toBe(2);
    expect(groups.size.get('other')).toBe(1);
    expect(groups.mains.get('m')).toBe('m');
    expect(groups.mains.has('other')).toBe(false);
  });

  it('takes one main per app: the instance over the worker it runs, in either order', () => {
    for (const rows of [
      [worker('w', 'm'), main('m'), replica('r1', 'm', 1)],
      [main('m'), worker('w', 'm'), replica('r1', 'm', 1)],
    ]) {
      const groups = groupsInView(rows);
      expect(groups.mains.get('m')).toBe('m');
      expect(groups.size.get('m')).toBe(2);
    }
  });

  it('takes the worker as the main when its instance is not in view', () => {
    const groups = groupsInView([worker('w', 'm'), replica('r1', 'm', 1)]);
    expect(groups.mains.get('m')).toBe('w');
    expect(groups.size.get('m')).toBe(2);
  });

  it('gives each app instance one colour, by first appearance, however far apart its rows are', () => {
    const groups = groupsInView([main('a'), main('b'), replica('b1', 'b', 1), replica('a1', 'a', 1), plain('p')]);
    expect(groups.color.get('a')).toBe(0);
    expect(groups.color.get('b')).toBe(1);
    expect(groups.color.size).toBe(2);
  });

  it('badges the main and its replicas once each, and not the other task of the group', () => {
    const badges = badgesInView([worker('w', 'm'), main('m'), replica('r1', 'm', 1), plain('p')]);
    expect([...badges.keys()]).toEqual(['m', 'r1']);
    expect(badges.get('m')).toEqual({
      attribution: {app_instance: 'm', replica: false, replica_number: undefined}, groupSize: 2, color: 0, mainName: undefined
    });
    expect(badges.get('r1').attribution).toEqual({app_instance: 'm', replica: true, replica_number: 1});
  });

  it('names a replica after its main only where the main is not in view, and only in a sized view', () => {
    expect(badgesInView([replica('r1', 'm', 1)]).get('r1').mainName).toBe('serving');
    expect(badgesInView([main('m'), replica('r1', 'm', 1)]).get('r1').mainName).toBeUndefined();
    const unsized = badgesInView([replica('r1', 'm', 1)], {sized: false}).get('r1');
    expect(unsized.mainName).toBeUndefined();
    expect(unsized.groupSize).toBeUndefined();
  });

  it('takes the colours it is given, to share them between views', () => {
    const colors = new Map([['m', 4]]);
    expect(badgesInView([replica('r1', 'm', 1)], {colors}).get('r1').color).toBe(4);
  });

  it('reads a task-list row: a replica, a main that has scaled, nothing otherwise', () => {
    expect(taskAttribution({id: 'r', application: {main_instance: 'm', replica_number: 4}}))
      .toEqual({app_instance: 'm', replica: true, replica_number: 4});
    // the task lists get the reference expanded
    expect(taskAttribution({id: 'r', application: {main_instance: {id: 'm', name: 'serving'}, replica_number: 2}}))
      .toEqual({app_instance: 'm', replica: true, replica_number: 2});
    expect(taskAttribution({id: 'm', application: {replicas_created: 3}}))
      .toEqual({app_instance: 'm', replica: false});
    // an app instance that never scaled is not labelled "Main"
    expect(taskAttribution({id: 'a', application: {}})).toBeNull();
    expect(taskAttribution({id: 't'})).toBeNull();
  });
});
