import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { BridgeTransport } from '../../core/bridge/bridge-transport';
import {
  BridgeUserActionEvent,
  HostToBridgeCommand,
  PickedElementPayload,
  TargetRectPayload,
} from '../../core/models/bridge.model';
import { FlowDefinition } from '../../core/models/flow.model';
import { CreateFlowComponent } from './create-flow';

class MockCreatorBridge extends BridgeTransport {
  readonly readySubject = new Subject<void>();
  readonly rectSubject = new Subject<TargetRectPayload>();
  readonly actionSubject = new Subject<BridgeUserActionEvent>();
  readonly pickedSubject = new Subject<PickedElementPayload>();
  readonly cancelledSubject = new Subject<void>();

  readonly bridgeReady$ = this.readySubject.asObservable();
  readonly targetRect$ = this.rectSubject.asObservable();
  readonly userAction$ = this.actionSubject.asObservable();
  readonly elementPicked$ = this.pickedSubject.asObservable();
  readonly pickerCancelled$ = this.cancelledSubject.asObservable();

  readonly sentCommands: HostToBridgeCommand[] = [];

  sendCommand(command: HostToBridgeCommand): void {
    this.sentCommands.push(command);
  }

  connectActiveTab(): void {}
}

describe('CreateFlowComponent', () => {
  let fixture: ComponentFixture<CreateFlowComponent>;
  let component: CreateFlowComponent;
  let bridge: MockCreatorBridge;

  beforeEach(async () => {
    bridge = new MockCreatorBridge();
    await TestBed.configureTestingModule({
      imports: [CreateFlowComponent],
      providers: [{ provide: BridgeTransport, useValue: bridge }],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateFlowComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('validates step name and target before adding a step', () => {
    component.saveStep();
    expect(component.stepNameError()).toBe('Step name is required.');

    component.stepName.set('Open Form');
    component.saveStep();
    expect(component.stepNameError()).toBeNull();
    expect(component.targetError()).toBe(
      'Select a highlight target on the page first.',
    );
    expect(component.steps().length).toBe(0);
  });

  it('picks an element, supports reset selection, and creates a step', () => {
    component.togglePicker('step');
    expect(bridge.sentCommands).toContainEqual({ type: 'VD_START_PICKER' });

    bridge.pickedSubject.next({
      target: '[data-id="btn-new"]',
      targetText: '+ New PO',
      previewLabel: '<button> "+ New PO"',
      matchCount: 1,
      advanceOn: 'click',
    });
    expect(component.pickedElement()?.target).toBe('[data-id="btn-new"]');

    // Reset accidental selection
    component.clearSelection();
    expect(component.pickedElement()).toBeNull();
    expect(bridge.sentCommands).toContainEqual({
      type: 'VD_PREVIEW_TARGET',
      selector: null,
    });

    // Re-pick and save step
    component.stepName.set('Click New PO');
    component.togglePicker('step');
    bridge.pickedSubject.next({
      target: '[data-id="btn-new"]',
      targetText: '+ New PO',
      previewLabel: '<button> "+ New PO"',
      matchCount: 1,
      advanceOn: 'click',
    });
    component.saveStep();

    expect(component.steps().length).toBe(1);
    expect(component.steps()[0].title).toBe('Click New PO');
    expect(component.steps()[0].instruction).toBeNull();
  });

  it('adds and edits More Info items in the separate sub-menu', () => {
    component.openMoreInfoMenu();
    expect(component.showMoreInfoMenu()).toBe(true);

    component.togglePicker('info');
    bridge.pickedSubject.next({
      target: 'select[name="vendor"]',
      targetLabel: 'Vendor',
      previewLabel: '<select> (Vendor)',
      matchCount: 1,
      advanceOn: 'click',
    });
    expect(bridge.sentCommands).toContainEqual(
      expect.objectContaining({
        type: 'VD_HIGHLIGHT_INFO',
        selector: 'select[name="vendor"]',
      }),
    );

    component.infoTitle.set('Vendor');
    component.infoDescription.set('- **Required**: Approved supplier only');
    component.saveInfoItem();

    expect(component.stepMoreInfoItems().length).toBe(1);
    expect(component.stepMoreInfoItems()[0].title).toBe('Vendor');

    // Edit and cancel info item
    component.startEditInfoItem(0);
    expect(component.editingInfoIndex()).toBe(0);
    component.cancelInfoEdit();
    expect(component.editingInfoIndex()).toBeNull();

    component.closeMoreInfoMenu();
    expect(component.showMoreInfoMenu()).toBe(false);
  });

  it('loads an existing flow for editing, edits a step, and emits on Test Flow', () => {
    const existing: FlowDefinition = {
      flowId: 'existing-flow',
      title: 'Existing Flow',
      description: 'Desc',
      steps: [
        {
          id: 's1',
          title: 'First Step',
          target: '#btn-1',
          advanceOn: 'click',
        },
        {
          id: 's2',
          title: 'Second Step',
          target: '#btn-2',
          advanceOn: 'click',
        },
      ],
    };

    fixture.componentRef.setInput('initialFlow', existing);
    fixture.detectChanges();

    expect(component.steps().length).toBe(2);

    // Edit step 0
    component.startEditStep(0);
    component.stepName.set('Updated First Step');
    component.saveStep();
    expect(component.steps()[0].title).toBe('Updated First Step');

    // Reorder steps
    component.moveStep(0, 1);
    expect(component.steps()[0].id).toBe('s2');
    expect(component.steps()[1].id).toBe('s1');

    let emittedFlow: FlowDefinition | undefined;
    component.flowReadyToTest.subscribe((f) => (emittedFlow = f));
    component.testFlowNow();

    expect(emittedFlow?.flowId).toBe('existing-flow');
    expect(emittedFlow?.steps.length).toBe(2);
  });

  it('persists detected framework metadata from picked elements onto FlowDefinition', () => {
    component.flowTitle.set('WiseJ Flow');
    component.stepName.set('Click Add');
    component.togglePicker('step');
    bridge.pickedSubject.next({
      target: '[name="btnAdd"]',
      previewLabel: '<div> [name="btnAdd"]',
      matchCount: 1,
      advanceOn: 'click',
      framework: 'qooxdoo',
    });
    component.saveStep();

    const built = component.buildFlowDefinition();
    expect(built.framework).toBe('qooxdoo');
  });
});
