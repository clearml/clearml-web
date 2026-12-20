import {isHomeProject, isReservedTopLevelProjectName, homeArgumentAsShown} from './home-project';

describe('home-project (DAG-20977)', () => {
  it('recognizes a Home by the server\'s flag, never by its name', () => {
    expect(isHomeProject({home: true})).toBe(true);
    expect(isHomeProject({home: false})).toBe(false);
    expect(isHomeProject({name: 'Home'} as {home?: boolean})).toBe(false);
    expect(isHomeProject(null)).toBe(false);
    expect(isHomeProject(undefined)).toBe(false);
  });

  it('reserves the names the server does at the top level', () => {
    for (const name of ['Home', 'home', ' HOME ', 'Home (Alice)', 'home(x)', 'Home ()']) {
      expect(isReservedTopLevelProjectName(name)).toBe(true);
    }
    for (const name of ['Homework', 'My Home', 'Home Lab', 'Home-1', '', null, undefined]) {
      expect(isReservedTopLevelProjectName(name)).toBe(false);
    }
  });
  it('shows a stored "Home" project argument as the task project reads to someone else', () => {
    expect(homeArgumentAsShown('Home', 'Home (Alice)')).toBe('Home (Alice)');
    expect(homeArgumentAsShown(' home ', 'Home (Alice)')).toBe('Home (Alice)');
    // the owner's own Home, and any other project, read as stored
    expect(homeArgumentAsShown('Home', 'Home')).toBe('Home');
    expect(homeArgumentAsShown('Research', 'Home (Alice)')).toBe('Research');
    expect(homeArgumentAsShown('Home/sub', 'Home (Alice)')).toBe('Home/sub');
    expect(homeArgumentAsShown('Home', 'Homework (x)')).toBe('Home');
    expect(homeArgumentAsShown('Home', undefined)).toBe('Home');
  });
});
