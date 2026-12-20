import {TestBed} from '@angular/core/testing';
import {ModelDetailsReverterService} from './model-details-reverter.service';
import {IModelInfo} from '../../experiments/shared/common-experiment-model.model';

const model = (design: unknown, id = 'model-1') => ({
  id,
  name: id,
  ready: true,
  tags: [],
  system_tags: [],
  design,
}) as unknown as IModelInfo;

describe('ModelDetailsReverterService', () => {
  let service: ModelDetailsReverterService;

  beforeEach(() => {
    service = TestBed.inject(ModelDetailsReverterService);
  });

  describe('revertModelsDesign', () => {
    it('splits the design into rows', () => {
      const [detail] = service.revertModelsDesign(['model-1'], [model({design: 'layers = 3\nnote = "${layers}"'})]);

      expect(detail.design).toEqual(['layers = 3', 'note = "${layers}"']);
    });

    it('accepts a design stored directly as a string', () => {
      const [detail] = service.revertModelsDesign(['model-1'], [model('a\nb')]);

      expect(detail.design).toEqual(['a', 'b']);
    });

    it('returns an empty design for a model without one', () => {
      const [detail] = service.revertModelsDesign(['model-1'], [model(undefined)]);

      expect(detail.design).toEqual({});
    });

    it('keeps the order of the requested ids', () => {
      const details = service.revertModelsDesign(['b', 'a'], [model('a', 'a'), model('b', 'b')]);

      expect(details.map(detail => detail.id)).toEqual(['b', 'a']);
    });

    // Security report: the design was parsed by hocon-parser, which evaluates `${...}` substitutions with
    // eval(), so any workspace member who could write a model's design ran script in the session of whoever
    // compared that model
    it('never evaluates code in a substitution', () => {
      const marker = '__modelDesignPayloadRan';
      const design = `layers = 3\nnote = """\${layers;globalThis.${marker} = true}"""`;

      const [detail] = service.revertModelsDesign(['model-1'], [model({design})]);

      expect((globalThis as Record<string, unknown>)[marker]).toBeUndefined();
      expect(detail.design).toEqual(design.split('\n'));
    });

    it('never writes a design key onto the object prototype', () => {
      const [detail] = service.revertModelsDesign(['model-1'], [model({design: '__proto__.polluted = yes'})]);

      expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
      expect(detail.designTree).toBeUndefined();
    });
  });

  describe('designTree', () => {
    const designTree = (design: unknown) => service.revertModelsDesign(['model-1'], [model(design)])[0].designTree;

    it('is the parsed design, keeping substitutions as text', () => {
      expect(designTree({design: 'layers = 3\nnote = "${layers}"'})).toEqual({layers: '3', note: '${layers}'});
    });

    it('keeps the reported payload as text', () => {
      const marker = '__modelDesignTreePayloadRan';

      expect(designTree({design: `layers = 3\nnote = """\${layers;globalThis.${marker} = true}"""`}))
        .toEqual({layers: '3', note: `\${layers;globalThis.${marker} = true}`});
      expect((globalThis as Record<string, unknown>)[marker]).toBeUndefined();
    });

    it.each([
      ['prose', {design: 'A ResNet, trained for 3 days.'}],
      ['prototxt with repeated layers', {design: 'layer {\n  name: "a"\n}\nlayer {\n  name: "b"\n}'}],
      ['no design', undefined],
      ['a design that is not text', {design: {layers: 3}}],
      ['the tree\'s link marker as a key', {design: 'x { dataDictionary = 1 }'}],
      ['a key holding the tree\'s path separator', {design: '"a,b" = 1'}],
    ])('is undefined for %s', (_name, design) => {
      expect(designTree(design)).toBeUndefined();
    });
  });
});
