// Authored, synthetic fixtures. Replace only after the team supplies its final forms.
export const finalPresets=[
 {id:'abstraction',number:'01',title:'Abstraction',verb:'Find a meaning',summary:'Change the foreground. Ask AI what connects the visible thoughts.',ai:'AI proposes a framing, with hidden notes kept as constraints.',mode:'fold',question:'How could a small object help people share unfinished ideas?',notes:[
  'An unfinished idea needs somewhere to wait.','I hesitate to show a rough first draft.','A visible reminder can invite a second look.','Too many prompts can interrupt attention.','Paper keeps the marks of earlier decisions.','A folded corner can mark a place to return.','A small object can be passed between people.','Some thoughts need privacy before sharing.','A change in shape could invite a new reading.','The author should choose what to keep.','I want room for a reply in another voice.','A reminder should leave room to say no.'
 ],actions:[
  {id:'focus',label:'Fold a layer',hint:'Synthetic hinges: close F2, F4 and F8.',type:'hinges',states:[['F2',0],['F4',0],['F8',0]]},
  {id:'reveal',label:'Bring a detail back',hint:'Synthetic hinge: unfold F4.',type:'hinges',states:[['F4',180]]},
  {id:'flat',label:'Open the sheet',hint:'Unfold the provisional sheet.',type:'flat'}
 ]},
 {id:'reexperience',number:'03A',title:'Re-experience',verb:'Retrace a thought',summary:'Record a path. Return with one action and one cue at a time.',ai:'AI gives contextual cues; software checks the next action.',mode:'fold',question:'What might a sequence of actions help me revisit?',notes:[
  'Begin with something I noticed.','A folded corner marks where I paused.','What assumption did I make first?','There may be another way to frame this.','Leave room for a reply.','I can return without agreeing with my first idea.','Try one small change before deciding.','A missing detail can change the interpretation.','A path records actions, not what I remembered.','The order may help me revisit a question.','A new thought belongs on the back.','I choose what to carry forward.'
 ],actions:[
  {id:'record-path',label:'Record example path',hint:'Synthetic sequence: fold F2 → F3 → F7. Use once on an untouched, flat sheet, or record your own folds instead.',type:'record',states:[['F2',0],['F3',0],['F7',0]]},
  {id:'refold',label:'Refold with guidance',hint:'Prepare the starting state yourself, then retrace the recorded actions.',type:'guide',direction:'refold'},
  {id:'unfold',label:'Unfold with guidance',hint:'Reverse the recorded actions from their final state.',type:'guide',direction:'unfold'}
 ]},
 {id:'creativity',number:'03B',title:'New combinations',verb:'Connect distant ideas',summary:'Choose a contact between two thoughts. Explore a new possibility.',ai:'AI reads the explicitly contacted sides and suggests connections.',mode:'combine',question:'What new idea might emerge when two separate fragments meet?',notes:[
  'Leave space for an unfinished question.','A bookmark holds a place for later.','Some thoughts need a quiet surface.','A small light can draw attention.','A hand can change which words meet.','A crease keeps a trace of a choice.','A hinge joins things while allowing movement.','A reply can arrive after the conversation.','Keep the original thought available.','An empty chair can invite another person.','A surprising connection is only a possibility.','I want to decide which suggestion to keep.'
 ],actions:[
  {id:'bookmark-hinge',label:'Bookmark + hinge',hint:'Synthetic contact: F2 front ↔ F7 front. Other example contacts are released.',type:'contacts',pair:0},
  {id:'light-chair',label:'Light + empty chair',hint:'Synthetic contact: F4 front ↔ F10 front. Other example contacts are released.',type:'contacts',pair:1},
  {id:'release',label:'Release contacts',hint:'Synthetic release of both configured pairs.',type:'contacts',pair:null}
 ]}
];
export const finalPreset=id=>finalPresets.find(p=>p.id===id);
export const finalWiring={source:'synthetic',debounceMs:100,minSamples:3,
 wires:[{id:'A',panelId:'F2',side:'front'},{id:'B',panelId:'F7',side:'front'},{id:'C',panelId:'F4',side:'front'},{id:'D',panelId:'F10',side:'front'}],
 pairs:[{wireIds:['A','B'],closedWhen:'higher',closeThreshold:600,openThreshold:300},{wireIds:['C','D'],closedWhen:'higher',closeThreshold:600,openThreshold:300}]};
