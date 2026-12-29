pipeline {
  agent any

  options {
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
  }

  stages {
    stage('Test API') {
      agent {
        docker {
          image 'node:22-bookworm'
          reuseNode true
        }
      }
      environment {
        HOME = "${WORKSPACE}"
      }
      steps {
        dir('api') {
          sh 'npm ci'
          sh 'npm test'
        }
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build -t eventhub-app-web:${GIT_COMMIT} web
          docker build -t eventhub-app-api:${GIT_COMMIT} api
        '''
        
      }
    }
  }
}