define(['THREE'], function(THREE) {
  var exports = {};

  function makeTextSprite(text) {
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    var context = canvas.getContext('2d');
    context.fillStyle = 'rgba(18, 28, 38, 0.82)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#f3d55b';
    context.lineWidth = 4;
    context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    context.fillStyle = '#ffffff';
    context.font = '700 34px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2);
    var texture = new THREE.CanvasTexture(canvas);
    var material = new THREE.SpriteMaterial({map:texture, transparent:true, depthTest:false});
    var sprite = new THREE.Sprite(material);
    sprite.scale.set(70, 13, 1);
    return sprite;
  }

  exports.OpenWorld = function(client, game) {
    this.client = client;
    this.game = game;
    this.scene = client.scene;
    this.camera = client.camera;
    this.vehicle = game.progs.length ? game.progs[0].vehicle : null;
    if (!this.vehicle) {
      game.on('addvehicle', function(vehicle) {
        if (!this.vehicle) this.vehicle = vehicle;
      }.bind(this));
    }
    this.walking = false;
    this.jumpVelocity = 0;
    this.walkPosition = new THREE.Vector3();
    this.yaw = 0;
    this.timeOfDay = 0.18;
    this.weather = 0;
    this.weatherTimer = 0;
    this.rewards = [];
    this.buildings = [];
    this.traffic = [];
    this.pedestrians = [];
    this.worldLoaded = false;
    this.loadAlgiersMap();
    this.destroyed = false;

    this.createWorld();
    this.createHUD();
  };

  exports.OpenWorld.prototype.createWorld = function() {
    var roadMaterial = new THREE.MeshStandardMaterial({color:0x3d4347, roughness:0.82});
    var roadGeometry = new THREE.PlaneGeometry(24, 900);
    [[0,0,0],[0,0,Math.PI/2]].forEach(function(args) {
      var road = new THREE.Mesh(roadGeometry, roadMaterial);
      road.position.set(args[0], args[1], -2);
      road.rotation.z = args[2];
      road.receiveShadow = true;
      this.scene.add(road);
    }, this);

    var buildingMaterial = new THREE.MeshStandardMaterial({color:0xe6e0d2, roughness:0.75});
    var shutterMaterial = new THREE.MeshStandardMaterial({color:0x1f6c8a, roughness:0.55});
    var locations = [
      [-55,-45,18,12,26], [55,-35,16,14,20], [-75,45,24,18,34],
      [65,55,20,15,28], [-38,110,18,14,22], [42,130,22,16,31],
      [-120,120,30,20,38], [120,100,28,18,36]
    ];
    locations.forEach(function(l) {
      var building = new THREE.Mesh(new THREE.BoxGeometry(l[2], l[3], l[4]), buildingMaterial);
      building.position.set(l[0], l[1], l[4] / 2 - 2);
      building.castShadow = true;
      building.receiveShadow = true;
      this.scene.add(building);
      this.buildings.push({x:l[0], y:l[1], w:l[2], h:l[3], mesh:building});
      for (var i=-1;i<=1;i++) {
        var shutter = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.8, 0.12), shutterMaterial);
        shutter.position.set(l[0] + i * 4, l[1] - l[3]/2 - 0.12, 5);
        this.scene.add(shutter);
      }
    }, this);

    var landmarks = [
      {name:'Grande Poste', x:-95, y:-155},
      {name:'Didouche Mourad', x:0, y:-20},
      {name:'Algiers Waterfront', x:155, y:-210},
      {name:'Casbah', x:-150, y:180},
      {name:'Maqam Echahid', x:150, y:210}
    ];
    this.landmarks = landmarks;
    landmarks.forEach(function(point) {
      var label = makeTextSprite(point.name);
      label.position.set(point.x, point.y, 18);
      this.scene.add(label);
      var marker = new THREE.Mesh(
        new THREE.CylinderGeometry(4, 4, 1, 20),
        new THREE.MeshStandardMaterial({color:0xf3d55b, emissive:0x332200})
      );
      marker.position.set(point.x, point.y, 1);
      this.scene.add(marker);
    }, this);

    this.character = new THREE.Group();
    var body = new THREE.Mesh(
      typeof THREE.CapsuleGeometry === 'function' ? new THREE.CapsuleGeometry(1.2, 3.2, 8, 12) : new THREE.CylinderGeometry(1.2,1.2,4,12),
      new THREE.MeshStandardMaterial({color:0x263f73})
    );
    body.position.z = 2;
    body.castShadow = true;
    this.character.add(body);
    this.scene.add(this.character);
    this.character.visible = false;

    for (var i=0;i<18;i++) {
      var car = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 6.2, 1.8),
        new THREE.MeshStandardMaterial({color:i%3===0?0xff4a50:0xf4f1e8, roughness:0.45})
      );
      car.position.set((i%2?14:-14), -180 + i*24, 0);
      car.rotation.z = i%2?0:Math.PI;
      this.scene.add(car);
      this.traffic.push({mesh:car, speed:8+(i%5)*2, direction:i%2?-1:1});
    }

    for (var p=0;p<26;p++) {
      var person = new THREE.Mesh(
        typeof THREE.CapsuleGeometry === 'function' ? new THREE.CapsuleGeometry(0.45,1.5,4,8) : new THREE.CylinderGeometry(0.45,0.45,2,8),
        new THREE.MeshStandardMaterial({color:p%2?0x9e6b53:0x4d7da8})
      );
      person.position.set(-150+(p*37)%300, -130+(p*53)%280, 1);
      this.scene.add(person);
      this.pedestrians.push({mesh:person, phase:p*0.71});
    }

    var rainCount = 700;
    var rainPositions = new Float32Array(rainCount * 3);
    for (var r=0;r<rainCount;r++) {
      rainPositions[r*3]=(Math.random()-0.5)*500;
      rainPositions[r*3+1]=(Math.random()-0.5)*500;
      rainPositions[r*3+2]=Math.random()*120;
    }
    var rainGeometry = new THREE.BufferGeometry();
    if (typeof rainGeometry.setAttribute === 'function') {
      rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions,3));
    } else {
      rainGeometry.addAttribute('position', new THREE.BufferAttribute(rainPositions,3));
    }
    this.rain = new THREE.Points(rainGeometry, new THREE.PointsMaterial({color:0xbad9ff,size:0.35,transparent:true,opacity:0}));
    this.scene.add(this.rain);

    this.rewards = [
      {x:-95,y:-155,claimed:false},
      {x:-150,y:180,claimed:false},
      {x:155,y:-210,claimed:false},
      {x:150,y:210,claimed:false}
    ];
  };

  exports.OpenWorld.prototype.createHUD = function() {
    var panel = document.createElement('div');
    panel.id = 'algiers-world-hud';
    panel.innerHTML =
      '<canvas id="algiers-minimap" width="180" height="180"></canvas>' +
      '<div id="algiers-status">ALGIERS<br>F: enter/exit vehicle</div>' +
      '<div id="algiers-touch-controls">' +
        '<div class="touch-steering"><button data-code="37" aria-label="Steer left">◀</button><button data-code="39" aria-label="Steer right">▶</button></div>' +
        '<div class="touch-pedals"><button data-code="38" aria-label="Accelerate or walk forward">▲</button><button data-code="40" aria-label="Brake or walk backward">▼</button><button data-code="32" aria-label="Handbrake or jump">HB / JUMP</button><button data-action="vehicle" aria-label="Enter or exit vehicle">F</button></div>' +
      '</div>' +
      '<div id="algiers-attribution">Map style: OpenStreetMap contributors · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OSM contributors</a></div>';
    document.body.appendChild(panel);
    this.hud = panel;
    this.canvas = panel.querySelector('#algiers-minimap');
    this.status = panel.querySelector('#algiers-status');
    this.touchControls = panel.querySelector('#algiers-touch-controls');
    if (window.Capacitor || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
      this.touchControls.classList.add('visible');
      panel.classList.add('has-touch-controls');
    }
    this.touchControls.addEventListener('pointerdown', function(event) {
      var button = event.target.closest('button');
      if (!button) return;
      event.preventDefault();
      if (button.dataset.action === 'vehicle') {
        this.toggleWalking();
        return;
      }
      var code = Number(button.dataset.code);
      if (!code) return;
      this.client.keyDown[code] = true;
      button.classList.add('pressed');
      if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
    }.bind(this));
    ['pointerup','pointercancel','lostpointercapture'].forEach(function(name) {
      this.touchControls.addEventListener(name, function(event) {
        var button = event.target.closest('button[data-code]');
        if (!button) return;
        this.client.keyDown[Number(button.dataset.code)] = false;
        button.classList.remove('pressed');
      }.bind(this));
    }, this);
  };

  exports.OpenWorld.prototype.toggleWalking = function() {
    if (!this.vehicle && this.game && this.game.progs && this.game.progs.length) {
      this.vehicle = this.game.progs[0].vehicle;
    }
    if (!this.vehicle) return;
    this.walking = !this.walking;
    if (this.walking) {
      this.walkPosition.copy(this.vehicle.body.pos);
      this.walkPosition.z += 2;
      this.character.position.copy(this.walkPosition);
      this.character.visible = true;
      this.status.innerHTML = 'ON FOOT · WASD / arrows · Shift run · Space jump';
    } else {
      this.character.visible = false;
      if (this.vehicle && this.vehicle.body && this.vehicle.body.pos) {
        this.vehicle.body.pos.copy(this.walkPosition);
        this.vehicle.body.pos.z += 1;
      }
      this.status.innerHTML = 'ALGIERS<br>F: enter/exit vehicle';
    }
  };

  exports.OpenWorld.prototype.updateWalking = function(delta) {
    var keys = this.client.keyDown;
    var previousX=this.walkPosition.x;
    var previousY=this.walkPosition.y;
    var forward = (keys[87]||keys[38]?1:0)-(keys[83]||keys[40]?1:0);
    var strafe = (keys[68]||keys[39]?1:0)-(keys[65]||keys[37]?1:0);
    var run = keys[16]?1.8:1;
    if (forward||strafe) {
      var length = Math.sqrt(forward*forward+strafe*strafe);
      forward/=length; strafe/=length;
      this.walkPosition.x += strafe*delta*7*run;
      this.walkPosition.y += forward*delta*7*run;
      this.yaw=Math.atan2(forward,strafe);
      this.character.rotation.z=this.yaw;
    }
    for(var i=0;i<this.buildings.length;i++){
      var building=this.buildings[i];
      if(Math.abs(this.walkPosition.x-building.x)<building.w/2+1.5 &&
         Math.abs(this.walkPosition.y-building.y)<building.h/2+1.5){
        this.walkPosition.x=previousX;
        this.walkPosition.y=previousY;
        break;
      }
    }
    if (keys[32] && this.jumpVelocity === 0) this.jumpVelocity=9;
    this.jumpVelocity-=18*delta;
    this.walkPosition.z+=this.jumpVelocity*delta;
    if (this.walkPosition.z<2) {this.walkPosition.z=2;this.jumpVelocity=0;}
    var groundZ = 0;
    if (this.game.track && this.game.track.terrain) {
      var contact = this.game.track.terrain.getContact(this.walkPosition);
      if (contact && contact.surfacePos) groundZ=contact.surfacePos.z;
    }
    if (this.walkPosition.z < groundZ+2) this.walkPosition.z=groundZ+2;
    this.character.position.copy(this.walkPosition);

    var cameraOffset = new THREE.Vector3(-12*Math.sin(this.yaw),-12*Math.cos(this.yaw),9);
    this.camera.position.copy(this.walkPosition).add(cameraOffset);
    this.camera.lookAt(this.walkPosition.clone().add(new THREE.Vector3(0,0,3)));
  };

  exports.OpenWorld.prototype.updateAtmosphere = function(delta) {
    this.timeOfDay=(this.timeOfDay+delta/600)%1;
    var sun=Math.sin(this.timeOfDay*Math.PI*2);
    var night=sun<0;
    var ambient=this.scene.children.filter(function(o){return o.isAmbientLight;})[0];
    if (ambient) {
      ambient.intensity=night?0.35:1.1;
      ambient.color.set(night?0x1c2c62:0xdde7ff);
    }
    this.weatherTimer+=delta;
    if(this.weatherTimer>90){this.weatherTimer=0;this.weather=(this.weather+1)%3;}
    var rainAmount=this.weather===2?0.9:0;
    this.rain.material.opacity=rainAmount;
    if(this.rain.material.opacity) {
      var pos=this.rain.geometry.attributes.position.array;
      for(var i=1;i<pos.length;i+=3){pos[i]-=delta*85;if(pos[i]<-250)pos[i]=250;}
      this.rain.geometry.attributes.position.needsUpdate=true;
      this.rain.position.set(this.camera.position.x,this.camera.position.y,0);
    }
  };

  exports.OpenWorld.prototype.updateTraffic = function(delta) {
    for(var i=0;i<this.traffic.length;i++){
      var item=this.traffic[i];
      item.mesh.position.y+=item.speed*item.direction*delta;
      if(item.mesh.position.y>230)item.mesh.position.y=-230;
      if(item.mesh.position.y<-230)item.mesh.position.y=230;
    }
    for(var p=0;p<this.pedestrians.length;p++){
      var person=this.pedestrians[p];
      person.mesh.position.x+=Math.sin(this.timeOfDay*20+person.phase)*delta*0.8;
      person.mesh.position.y+=Math.cos(this.timeOfDay*20+person.phase)*delta*0.8;
    }
  };

  exports.OpenWorld.prototype.updateRewards = function() {
    var position=this.walking?this.walkPosition:(this.vehicle?this.vehicle.body.pos:null);
    if(!position)return;
    for(var i=0;i<this.rewards.length;i++){
      var reward=this.rewards[i];
      if(!reward.claimed&&Math.hypot(position.x-reward.x,position.y-reward.y)<12){
        reward.claimed=true;
        this.status.innerHTML='REWARD COLLECTED · +250 XP';
        var score=parseInt(localStorage.getItem('algiers-xp')||'0',10)+250;
        localStorage.setItem('algiers-xp',String(score));
      }
    }
  };

  exports.OpenWorld.prototype.updateMinimap = function() {
    var context=this.canvas.getContext('2d');
    context.clearRect(0,0,180,180);
    context.fillStyle='rgba(18,28,38,0.88)';
    context.fillRect(0,0,180,180);
    context.strokeStyle='rgba(255,255,255,0.5)';
    context.lineWidth=8;
    context.beginPath();context.moveTo(90,-10);context.lineTo(90,190);context.stroke();
    context.beginPath();context.moveTo(-10,90);context.lineTo(190,90);context.stroke();
    context.fillStyle='#f3d55b';
    this.landmarks.forEach(function(point){
      context.beginPath();
      context.arc(90+point.x/3.4,90+point.y/3.4,4,0,Math.PI*2);
      context.fill();
    });
    var position=this.walking?this.walkPosition:(this.vehicle?this.vehicle.body.pos:null);
    if(position){
      context.fillStyle='#ff4a50';
      context.beginPath();
      context.arc(90+position.x/3.4,90+position.y/3.4,6,0,Math.PI*2);
      context.fill();
    }
  };

  exports.OpenWorld.prototype.loadAlgiersMap = function() {
    if (typeof fetch !== 'function') return;
    var url = window.BASE_PATH + '/v1/algiers.geojson';
    fetch(url).then(function(response) {
      return response.ok ? response.json() : null;
    }).then(function(data) {
      if (!data) return;
      this.mapData = data;
      this.worldLoaded = true;
      this.status && (this.status.title =
        'Map data: © OpenStreetMap contributors · https://www.openstreetmap.org/copyright');
    }.bind(this)).catch(function() {});
  };

  exports.OpenWorld.prototype.updateLOD = function() {
    var position = this.walking ? this.walkPosition :
      (this.vehicle && this.vehicle.body ? this.vehicle.body.pos : null);
    if (!position) position = this.camera.position;
    for (var b=0;b<this.buildings.length;b++) {
      var building=this.buildings[b];
      var distance=Math.hypot(position.x-building.x,position.y-building.y);
      building.mesh.visible=distance<260;
    }
    for (var i=0;i<this.traffic.length;i++) {
      var traffic=this.traffic[i];
      var trafficDistance=Math.hypot(position.x-traffic.mesh.position.x,position.y-traffic.mesh.position.y);
      traffic.mesh.visible=trafficDistance<240;
    }
    for (var p=0;p<this.pedestrians.length;p++) {
      var pedestrian=this.pedestrians[p];
      var pedestrianDistance=Math.hypot(position.x-pedestrian.mesh.position.x,position.y-pedestrian.mesh.position.y);
      pedestrian.mesh.visible=pedestrianDistance<180;
    }
  };

  exports.OpenWorld.prototype.update = function(camera,delta) {
    if(this.destroyed)return;
    if(this.walking)this.updateWalking(delta);
    this.updateAtmosphere(delta);
    this.updateTraffic(delta);
    this.updateLOD();
    this.updateRewards();
    this.updateMinimap();
  };

  exports.OpenWorld.prototype.destroy = function() {
    this.destroyed=true;
    if(this.hud)this.hud.remove();
  };

  return exports;
});
