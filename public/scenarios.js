// The actions below are authored examples, never prewritten AI answers.
const write=(id,text,side='front')=>({type:'write',id,text,side});
const fold=(id,angle=0)=>({type:'angle',id,angle});
const mode=value=>({type:'mode',value});
const view=value=>({type:'view',value});
const ai=kind=>({type:'ai',kind});
const step=(title,paper,aiRole,actions)=>({title,paper,aiRole,actions});
export const scenarios=[
 {id:'meaning',title:'Find a new perspective',short:'Write → fold → reveal',template:'eleanor',question:'How could a phone stand be stable in use and easy to carry?',steps:[
  step('Start with an open sheet','Four sample thoughts appear on the front.','AI waits. These are example human notes, not AI output.',[view('top'),write('F1','The stand tips over when upright.'),write('F2','A wider base works, but feels bulky.'),write('F3','People want it to fold flat.'),write('F4','A paper hinge held 200 g in one test.')]),
  step('Choose what stays in view','Fold F2 and F4 behind the other thoughts.','The visible notes become the foreground. Hidden notes still constrain the interpretation.',[view('perspective'),fold('F2'),fold('F4')]),
  step('Let the fold suggest a meaning','Pause with F1 and F3 visible.','Live AI proposes a framing from this arrangement and explains its sources.',[ai('abstract')]),
  step('Bring one detail back','Unfold F2: the wider base returns to view.','That detail changes the evidence the AI can foreground.',[fold('F2',180)]),
  step('Read the changed arrangement','The same paper now reveals a different set of notes.','Live AI makes a new reading. Compare it with the earlier one in the history.',[ai('abstract')])
 ]},
 {id:'revisit',title:'Meet your past thinking',short:'Write → return → reinterpret',template:'eleanor',question:'How can I carry a useful idea into a new situation?',steps:[
  step('Leave a thought for later','Write the original notes on the front.','AI waits while the sample author writes.',[view('top'),write('F1','A large base makes the stand stable.'),write('F2','I want to carry it in my pocket.'),write('F3','One shape may not work everywhere.'),write('F4','I could try a paper hinge.')]),
  step('Fold the original thinking','Fold F1 and F2 into a small packet.','AI has not inferred that these ideas are forgotten or unimportant.',[view('perspective'),fold('F1'),fold('F2')]),
  step('Keep a first interpretation','Pause to read the original arrangement.','Live AI offers an initial abstraction.',[ai('abstract')]),
  step('Imagine coming back later','Unfold F1 and F2. This demo skips elapsed time; it is not a study waiting period.','AI will compare recorded notes, not infer how well you remembered.',[mode('revisit'),fold('F1',180),fold('F2',180)]),
  step('Add your present thinking','Flip the sheet and write new responses in blue on the back.','Original front notes remain preserved.',[view('back'),write('F1','Stability matters during use, not in my pocket.','back'),write('F2','It could unfold wide for use and fold flat for carrying.','back')]),
  step('See what changed','Read past and present together.','Live AI compares the front with the new back notes and offers a reinterpretation.',[ai('compare')])
 ]},
 {id:'connect',title:'Connect distant ideas',short:'Write → reshape → connect',template:'linda',question:'How might physical folding help someone develop an idea?',steps:[
  step('Put separate ideas on paper','Four different fragments appear on the tabs.','AI waits; the starting fragments are scripted example notes.',[view('top'),write('F1','A bookmark brings me back to a place.'),write('F2','A question can stay open for days.'),write('F3','A hinge holds two things together.'),write('F4','Making space can change what I notice.')]),
  step('Give the thoughts a shape','Raise F1 and F3 around the center.','Angles describe folds. They do not by themselves prove that two faces touch.',[view('perspective'),fold('F1',60),fold('F3',95)]),
  step('Choose a connection','Select F1 and F3 as a meaningful pair.','The app sends a confirmed group: bookmark + hinge.',[mode('combine'),{type:'contact',ids:['F1','F3']}]),
  step('Explore the juxtaposition','Keep the selected pair in view.','Live AI synthesizes these two fragments and suggests possible directions.',[ai('combine')]),
  step('Leave room for your own idea','The sample author adds a thought, then unfolds F3.','Human ideas are stored separately from AI suggestions. Moving the paper clears the old contact.',[{type:'idea',text:'A folded corner could act as a bookmark for an unfinished question.'},fold('F3',180)]),
  step('Choose a next experiment','The paper stays open for the next move.','Live AI proposes a concrete question to take forward.',[ai('reflect')])
 ]},
 {id:'replay',title:'Retrace a thought',short:'Write → fold → replay',template:'haoran',question:'What can a sequence of folds help me revisit?',steps:[
  step('Create four memory fragments','Write notes across an accordion strip.','AI waits while the example author leaves a trail.',[view('top'),write('F5','Start with an observation.'),write('F2','Question the first assumption.'),write('F3','Leave room for another view.'),write('F4','Try a small experiment.')]),
  step('Record a path','Fold F2, then F4, then F5.','Software records the order exactly; AI does not guess it.',[view('perspective'),fold('F2'),fold('F4'),fold('F5')]),
  step('Open the sheet and ask for a cue','Reset the physical state while keeping the original path.','Live AI gives a grounded cue for the first recorded fold.',[mode('replay'),ai('cue')]),
  step('Follow the first cue','The example author folds F2.','Software checks the match. Live AI gives the next contextual cue.',[fold('F2'),ai('cue')]),
  step('Finish the path','Fold F4, then F5 again.','The completed order is checked deterministically. Live AI reflects on the sequence; it is not a memory score.',[fold('F4'),fold('F5'),ai('cue')])
 ]},
 {id:'fortune',title:'Open another possibility',short:'Write → make pockets → open ↔ / ↕',template:'fortune',question:'What changes when different fragments share the opening?',steps:[
  step('Begin with the unfolded square','Write eight short notes in the eight sectors.','AI waits while these example human fragments are written.',[view('top'),write('F1','Make it portable.'),write('F2','Let it unfold.'),write('F3','Leave a surprise.'),write('F4','Keep it simple.'),write('F5','Protect the fragile part.'),write('F6','Show the connection.'),write('F7','Invite another person.'),write('F8','Make room for change.')]),
  step('Form four finger pockets','The corners fold inward twice and the pockets open.','The original notes are preserved. Eight note sectors travel with the same sheet.',[view('perspective'),{type:'form',pose:'pockets'}]),
  step('Open across','Open the linked pockets in the first direction.','The selected opening foregrounds one pair of pockets. Live AI reads this recorded arrangement.',[{type:'form',pose:'open-x'},ai('abstract')]),
  step('Turn the opening','Open in the other direction.','A different set of note sectors becomes the foreground. Live AI proposes another reading.',[{type:'form',pose:'open-y'},ai('abstract')]),
  step('Return to the whole sheet','Unfold the square again.','Every original fragment is available to revisit. Keep a thought of your own.',[{type:'form',pose:'flat'}])
 ]}
];
